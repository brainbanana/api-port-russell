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

const ORIGIN = "http://localhost:3000";

const validUser = {

    name: "Nouvel Utilisateur",

    email: "nouveau@example.test",

    password: "MotDePasseFictif123!"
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

    mock.method(User, "findById", () => ({

        select: () => ({

            lean: async () => ({

                _id: USER_ID,

                tokenVersion: 0
            })
        })
    }));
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

    existingUser = null,

    databaseError = null

} = {}) {

    mock.method(User, "exists", async () => {

        return existingUser;
    });

    return mock.method(

        User.collection,

        "insertOne",

        async (document) => {

            if (databaseError) {

                throw databaseError;
            }

            return {

                acknowledged: true,

                insertedId: document._id
            };
        }
    );
}


// ==========================================
// REQUETE HTTP AUTHENTIFIEE
// ==========================================

function createUserRequest(data) {

    return request(app)
        .post("/users")
        .set("Authorization", `Bearer ${token}`)
        .send(data);
}


// ==========================================
// TEST 1 - CREATION REUSSIE
// ==========================================

test("POST /users cree un utilisateur", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 201);

    assert.equal(
        response.body.name,
        validUser.name
    );

    assert.equal(
        response.body.email,
        validUser.email
    );

    assert.match(
        response.body.id,
        /^[a-f0-9]{24}$/i
    );

    assert.equal(
        insertion.mock.callCount(),
        1
    );
});


// ==========================================
// TEST 2 - NORMALISATION DES DONNEES
// ==========================================

test("POST /users normalise le nom et l'adresse e-mail", async () => {

    simulateDatabase();

    const response = await createUserRequest({

        ...validUser,

        name: "  Nouvel Utilisateur  ",

        email: "  NOUVEAU@EXAMPLE.TEST  "
    });

    assert.equal(response.status, 201);

    assert.equal(
        response.body.name,
        "Nouvel Utilisateur"
    );

    assert.equal(
        response.body.email,
        "nouveau@example.test"
    );
});


// ==========================================
// TEST 3 - CONFIDENTIALITE
// ==========================================

test("POST /users ne retourne aucune donnee confidentielle", async () => {

    simulateDatabase();

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 201);

    assert.deepEqual(

        Object.keys(response.body).sort(),

        PUBLIC_FIELDS
    );
});


// ==========================================
// TEST 4 - INTERDICTION DU CACHE
// ==========================================

test("POST /users interdit la mise en cache", async () => {

    simulateDatabase();

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 201);

    assert.equal(

        response.headers["cache-control"],

        "no-store"
    );
});


// ==========================================
// TEST 5 - NOM MANQUANT
// ==========================================

test("POST /users refuse un nom manquant", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest({

        email: validUser.email,

        password: validUser.password
    });

    assert.equal(response.status, 400);

    assert.equal(
        insertion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 6 - EMAIL INVALIDE
// ==========================================

test("POST /users refuse une adresse e-mail invalide", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest({

        ...validUser,

        email: "adresse-invalide"
    });

    assert.equal(response.status, 400);

    assert.equal(
        insertion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 7 - MOT DE PASSE TROP COURT
// ==========================================

test("POST /users refuse un mot de passe trop court", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest({

        ...validUser,

        password: "court"
    });

    assert.equal(response.status, 400);

    assert.equal(
        insertion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 8 - LIMITE BCRYPT
// ==========================================

test("POST /users refuse un mot de passe de plus de 72 octets", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest({

        ...validUser,

        password: "é".repeat(37)
    });

    assert.equal(response.status, 400);

    assert.equal(
        insertion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 9 - CHAMP NON AUTORISE
// ==========================================

test("POST /users refuse la modification directe de tokenVersion", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest({

        ...validUser,

        tokenVersion: 99
    });

    assert.equal(response.status, 400);

    assert.equal(
        insertion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 10 - EMAIL DEJA UTILISE
// ==========================================

test("POST /users refuse une adresse e-mail deja utilisee", async () => {

    const insertion = simulateDatabase({

        existingUser: {

            _id: USER_ID
        }
    });

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 409);

    assert.equal(

        response.body.error,

        "Cette adresse e-mail est déjà utilisée"
    );

    assert.equal(
        insertion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 11 - DOUBLON MONGODB
// ==========================================

test("POST /users gere une erreur MongoDB E11000", async () => {

    const duplicateError = new Error(
        "Duplicate key"
    );

    duplicateError.code = 11000;

    simulateDatabase({

        databaseError: duplicateError
    });

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 409);

    assert.equal(

        response.body.error,

        "Cette adresse e-mail est déjà utilisée"
    );
});


// ==========================================
// TEST 12 - COOKIE JWT ET CSRF
// ==========================================

test("POST /users accepte un cookie JWT avec une origine autorisee", async () => {

    simulateDatabase();

    const response = await request(app)
        .post("/users")
        .set("Cookie", `token=${token}`)
        .set("Origin", ORIGIN)
        .send(validUser);

    assert.equal(response.status, 201);

    assert.equal(
        response.body.email,
        validUser.email
    );
});


// ==========================================
// TEST 13 - ERREUR MONGODB INATTENDUE
// ==========================================

test("POST /users masque les details des erreurs MongoDB", async () => {

    simulateDatabase({

        databaseError: new Error(
            "Information technique confidentielle"
        )
    });

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {

        error: "Erreur interne du serveur"
    });
});


// ==========================================
// TEST 14 - HACHAGE DU MOT DE PASSE
// ==========================================

test("POST /users hache le mot de passe avant insertion", async () => {

    const insertion = simulateDatabase();

    const response = await createUserRequest(
        validUser
    );

    assert.equal(response.status, 201);

    assert.equal(
        insertion.mock.callCount(),
        1
    );

    const document =
        insertion.mock.calls[0].arguments[0];

    assert.notEqual(

        document.password,

        validUser.password
    );

    assert.match(

        document.password,

        /^\$2[aby]\$12\$/
    );

    assert.equal(

        await bcrypt.compare(

            validUser.password,

            document.password
        ),

        true
    );

    assert.equal(
        document.tokenVersion,
        0
    );

    assert.equal(
        response.body.password,
        undefined
    );

    assert.equal(
        response.body.tokenVersion,
        undefined
    );
});