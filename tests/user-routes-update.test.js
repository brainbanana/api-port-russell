"use strict";

const {
    test,
    beforeEach,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const request = require("supertest");
const bcrypt = require("bcrypt");

const { randomBytes } = require("node:crypto");

const User = require("../models/user");

const {
    generateToken
} = require("../services/jwt");

const app = require("../server");


// ==========================================
// DONNEES FICTIVES
// ==========================================

const USER_ID = "507f1f77bcf86cd799439011";

const TARGET_ID = "507f1f77bcf86cd799439012";

const ORIGIN = "http://localhost:3000";

const OLD_PASSWORD = "AncienMotDePasse123!";

const NEW_PASSWORD = "NouveauMotDePasse456!";

const OLD_HASH = bcrypt.hashSync(
    OLD_PASSWORD,
    12
);

const validUpdate = {

    name: "Utilisateur Modifie",

    email: "modification@example.test"
};

const PUBLIC_FIELDS = [

    "id",
    "name",
    "email",
    "createdAt",
    "updatedAt"
].sort();


// ==========================================
// ENVIRONNEMENT DE TEST
// ==========================================

const originalEnvironment = {

    JWT_SECRET: process.env.JWT_SECRET,

    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,

    APP_ORIGIN: process.env.APP_ORIGIN,

    NODE_ENV: process.env.NODE_ENV
};

let token;


// ==========================================
// PREPARATION DES TESTS
// ==========================================

beforeEach(() => {

    process.env.NODE_ENV = "test";

    process.env.JWT_SECRET =
        randomBytes(64).toString("hex");

    process.env.JWT_EXPIRES_IN = "1h";

    process.env.APP_ORIGIN = ORIGIN;

    token = generateToken(USER_ID, 0);
});


// ==========================================
// RESTAURATION APRES CHAQUE TEST
// ==========================================

afterEach(() => {

    mock.restoreAll();

    for (const [key, value] of Object.entries(
        originalEnvironment
    )) {

        if (value === undefined) {

            delete process.env[key];

        } else {

            process.env[key] = value;
        }
    }
});


// ==========================================
// SIMULATION DE MONGODB
// ==========================================

function simulateDatabase({

    targetExists = true,

    duplicateEmail = false,

    databaseError = null

} = {}) {

    const targetUser = User.hydrate({

        _id: TARGET_ID,

        name: "Utilisateur Initial",

        email: "initial@example.test",

        password: OLD_HASH,

        tokenVersion: 3,

        createdAt: new Date("2026-01-01"),

        updatedAt: new Date("2026-01-01"),

        __v: 0
    });

    mock.method(User, "findById", (id) => ({

        select: () => {

            if (id === USER_ID) {

                return {

                    lean: async () => ({

                        _id: USER_ID,

                        tokenVersion: 0
                    })
                };
            }

            return Promise.resolve(

                id === TARGET_ID && targetExists

                    ? targetUser

                    : null
            );
        }
    }));

    mock.method(User, "exists", async () => {

        return duplicateEmail

            ? { _id: USER_ID }

            : null;
    });

    const update = mock.method(

        User.collection,

        "updateOne",

        async () => {

            if (databaseError) {

                throw databaseError;
            }

            return {

                acknowledged: true,

                matchedCount: 1,

                modifiedCount: 1
            };
        }
    );

    return {

        targetUser,

        update
    };
}


// ==========================================
// REQUETE HTTP AUTHENTIFIEE
// ==========================================

function updateUserRequest(
    data,
    id = TARGET_ID
) {

    return request(app)
        .put(`/users/${id}`)
        .set("Authorization", `Bearer ${token}`)
        .send(data);
}


// ==========================================
// TEST 1 - MODIFICATION REUSSIE
// ==========================================

test("PUT /users/:id modifie un utilisateur", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 200);

    assert.equal(response.body.id, TARGET_ID);

    assert.equal(
        response.body.name,
        validUpdate.name
    );

    assert.equal(
        response.body.email,
        validUpdate.email
    );

    assert.equal(
        update.mock.callCount(),
        1
    );
});


// ==========================================
// TEST 2 - NORMALISATION
// ==========================================

test("PUT /users/:id normalise les donnees", async () => {

    simulateDatabase();

    const response = await updateUserRequest({

        name: "  Utilisateur Modifie  ",

        email: "  MODIFICATION@EXAMPLE.TEST  "
    });

    assert.equal(response.status, 200);

    assert.equal(
        response.body.name,
        validUpdate.name
    );

    assert.equal(
        response.body.email,
        validUpdate.email
    );
});


// ==========================================
// TEST 3 - CONFIDENTIALITE
// ==========================================

test("PUT /users/:id exclut les donnees confidentielles", async () => {

    simulateDatabase();

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 200);

    assert.deepEqual(

        Object.keys(response.body).sort(),

        PUBLIC_FIELDS
    );
});


// ==========================================
// TEST 4 - INTERDICTION DU CACHE
// ==========================================

test("PUT /users/:id interdit la mise en cache", async () => {

    simulateDatabase();

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 200);

    assert.equal(

        response.headers["cache-control"],

        "no-store"
    );
});


// ==========================================
// TEST 5 - IDENTIFIANT INVALIDE
// ==========================================

test("PUT /users/:id refuse un identifiant invalide", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest(

        validUpdate,

        "identifiant-invalide"
    );

    assert.equal(response.status, 400);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 6 - UTILISATEUR INTROUVABLE
// ==========================================

test("PUT /users/:id retourne 404 si utilisateur absent", async () => {

    const { update } = simulateDatabase({

        targetExists: false
    });

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 404);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 7 - NOM MANQUANT
// ==========================================

test("PUT /users/:id refuse un nom manquant", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest({

        email: validUpdate.email
    });

    assert.equal(response.status, 400);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 8 - EMAIL INVALIDE
// ==========================================

test("PUT /users/:id refuse un email invalide", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest({

        ...validUpdate,

        email: "adresse-invalide"
    });

    assert.equal(response.status, 400);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 9 - EMAIL DEJA UTILISE
// ==========================================

test("PUT /users/:id refuse un email deja utilise", async () => {

    const { update } = simulateDatabase({

        duplicateEmail: true
    });

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 409);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 10 - CHAMP NON AUTORISE
// ==========================================

test("PUT /users/:id refuse une modification directe de tokenVersion", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest({

        ...validUpdate,

        tokenVersion: 99
    });

    assert.equal(response.status, 400);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 11 - MOT DE PASSE TROP COURT
// ==========================================

test("PUT /users/:id refuse un mot de passe trop court", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest({

        ...validUpdate,

        password: "court"
    });

    assert.equal(response.status, 400);

    assert.equal(
        update.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 12 - CONSERVATION DU MOT DE PASSE
// ==========================================

test("PUT /users/:id conserve le mot de passe si non modifie", async () => {

    const {

        targetUser,

        update

    } = simulateDatabase();

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 200);

    assert.equal(
        update.mock.callCount(),
        1
    );

    assert.equal(
        targetUser.password,
        OLD_HASH
    );

    assert.equal(
        targetUser.tokenVersion,
        3
    );

    const operation =
        update.mock.calls[0].arguments[1];

    assert.equal(
        operation.$set?.password,
        undefined
    );

    assert.equal(
        operation.$inc?.tokenVersion,
        undefined
    );

    assert.equal(
        operation.$set?.tokenVersion,
        undefined
    );
});


// ==========================================
// TEST 13 - HACHAGE DU NOUVEAU MOT DE PASSE
// ==========================================

test("PUT /users/:id hache le nouveau mot de passe", async () => {

    const { update } = simulateDatabase();

    const response = await updateUserRequest({

        ...validUpdate,

        password: NEW_PASSWORD
    });

    assert.equal(response.status, 200);

    assert.equal(
        update.mock.callCount(),
        1
    );

    const operation =
        update.mock.calls[0].arguments[1];

    const newHash = operation.$set.password;

    assert.notEqual(newHash, NEW_PASSWORD);

    assert.notEqual(newHash, OLD_HASH);

    assert.match(
        newHash,
        /^\$2[aby]\$12\$/
    );

    assert.equal(

        await bcrypt.compare(
            NEW_PASSWORD,
            newHash
        ),

        true
    );

    assert.equal(

        await bcrypt.compare(
            OLD_PASSWORD,
            newHash
        ),

        false
    );

    assert.equal(
        response.body.password,
        undefined
    );
});


// ==========================================
// TEST 14 - INCREMENTATION DE TOKENVERSION
// ==========================================

test("PUT /users/:id incremente tokenVersion lors du changement de mot de passe", async () => {

    const {

        targetUser,

        update

    } = simulateDatabase();

    const response = await updateUserRequest({

        ...validUpdate,

        password: NEW_PASSWORD
    });

    assert.equal(response.status, 200);

    assert.equal(
        targetUser.tokenVersion,
        4
    );

    assert.equal(
        update.mock.callCount(),
        1
    );

    const operation =
        update.mock.calls[0].arguments[1];

    assert.equal(
        operation.$inc.tokenVersion,
        1
    );

    assert.ok(
        operation.$set.password
    );

    assert.equal(
        response.body.tokenVersion,
        undefined
    );
});


// ==========================================
// TEST 15 - COOKIE JWT ET CSRF
// ==========================================

test("PUT /users/:id accepte un cookie JWT avec une origine autorisee", async () => {

    simulateDatabase();

    const response = await request(app)
        .put(`/users/${TARGET_ID}`)
        .set("Cookie", `token=${token}`)
        .set("Origin", ORIGIN)
        .send(validUpdate);

    assert.equal(response.status, 200);

    assert.equal(
        response.body.email,
        validUpdate.email
    );
});


// ==========================================
// TEST 16 - ERREUR MONGODB INATTENDUE
// ==========================================

test("PUT /users/:id masque les details des erreurs MongoDB", async () => {

    simulateDatabase({

        databaseError: new Error(
            "Information technique confidentielle"
        )
    });

    const response = await updateUserRequest(
        validUpdate
    );

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {

        error: "Erreur interne du serveur"
    });
});