"use strict";

const {
    test,
    beforeEach,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const request = require("supertest");

const { randomBytes } = require("node:crypto");

const User = require("../models/user");

const userDeletionService = require(
    "../services/userDeletion"
);

const {
    generateToken
} = require("../services/jwt");


// ==========================================
// DONNEES FICTIVES
// ==========================================

const USER_ID = "507f1f77bcf86cd799439011";

const TARGET_ID = "507f1f77bcf86cd799439012";

const ORIGIN = "http://localhost:3000";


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
// RECHARGEMENT DES MODULES
// ==========================================

function clearApplicationCache() {

    delete require.cache[
        require.resolve("../server")
    ];

    delete require.cache[
        require.resolve("../routes/user")
    ];

    delete require.cache[
        require.resolve("../controllers/user")
    ];
}


// ==========================================
// RESTAURATION APRES CHAQUE TEST
// ==========================================

afterEach(() => {

    mock.restoreAll();

    clearApplicationCache();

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
// SIMULATION DU SERVICE DE SUPPRESSION
// ==========================================

function simulateDeletion({

    status = 200,

    message = "Utilisateur supprimé avec succès",

    error = null,

    databaseError = null

} = {}) {

    const deletion = mock.method(

        userDeletionService,

        "deleteUserSafely",

        async () => {

            if (databaseError) {

                throw databaseError;
            }

            if (status !== 200) {

                return {

                    status,

                    error
                };
            }

            return {

                status,

                message
            };
        }
    );

    clearApplicationCache();

    const app = require("../server");

    return {

        app,

        deletion
    };
}


// ==========================================
// REQUETE HTTP AUTHENTIFIEE
// ==========================================

function deleteUserRequest(
    app,
    id = TARGET_ID
) {

    return request(app)
        .delete(`/users/${id}`)
        .set("Authorization", `Bearer ${token}`);
}


// ==========================================
// TEST 1 - SUPPRESSION REUSSIE
// ==========================================

test("DELETE /users/:id supprime un utilisateur", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 200);

    assert.equal(

        response.body.message,

        "Utilisateur supprimé avec succès"
    );

    assert.equal(
        deletion.mock.callCount(),
        1
    );
});


// ==========================================
// TEST 2 - CONFIDENTIALITE
// ==========================================

test("DELETE /users/:id exclut les donnees confidentielles", async () => {

    const { app } = simulateDeletion();

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 200);

    assert.deepEqual(

        Object.keys(response.body),

        ["message"]
    );
});


// ==========================================
// TEST 3 - INTERDICTION DU CACHE
// ==========================================

test("DELETE /users/:id interdit la mise en cache", async () => {

    const { app } = simulateDeletion();

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 200);

    assert.equal(

        response.headers["cache-control"],

        "no-store"
    );
});


// ==========================================
// TEST 4 - IDENTIFIANT INVALIDE
// ==========================================

test("DELETE /users/:id refuse un identifiant invalide", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await deleteUserRequest(

        app,

        "identifiant-invalide"
    );

    assert.equal(response.status, 400);

    assert.equal(

        response.body.error,

        "Identifiant utilisateur invalide"
    );

    assert.equal(
        deletion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 5 - UTILISATEUR INTROUVABLE
// ==========================================

test("DELETE /users/:id retourne 404 si utilisateur absent", async () => {

    const { app } = simulateDeletion({

        status: 404,

        error: "Utilisateur introuvable"
    });

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 404);

    assert.equal(

        response.body.error,

        "Utilisateur introuvable"
    );
});


// ==========================================
// TEST 6 - AUTO-SUPPRESSION INTERDITE
// ==========================================

test("DELETE /users/:id transmet le refus d'auto-suppression", async () => {

    const { app, deletion } = simulateDeletion({

        status: 409,

        error: "Vous ne pouvez pas supprimer votre propre compte"
    });

    const response = await deleteUserRequest(

        app,

        USER_ID
    );

    assert.equal(response.status, 409);

    assert.equal(

        response.body.error,

        "Vous ne pouvez pas supprimer votre propre compte"
    );

    assert.deepEqual(

        deletion.mock.calls[0].arguments,

        [USER_ID, USER_ID]
    );
});


// ==========================================
// TEST 7 - PROTECTION DU DERNIER COMPTE
// ==========================================

test("DELETE /users/:id transmet le refus de supprimer le dernier compte", async () => {

    const { app } = simulateDeletion({

        status: 409,

        error: "Impossible de supprimer le dernier compte utilisateur"
    });

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 409);

    assert.equal(

        response.body.error,

        "Impossible de supprimer le dernier compte utilisateur"
    );
});


// ==========================================
// TEST 8 - DEMANDEUR SUPPRIME
// ==========================================

test("DELETE /users/:id refuse une session devenue invalide", async () => {

    const { app } = simulateDeletion({

        status: 401,

        error: "Session invalide. Veuillez vous reconnecter."
    });

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 401);

    assert.equal(

        response.body.error,

        "Session invalide. Veuillez vous reconnecter."
    );
});


// ==========================================
// TEST 9 - COOKIE JWT ET CSRF
// ==========================================

test("DELETE /users/:id accepte un cookie avec une origine autorisee", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await request(app)
        .delete(`/users/${TARGET_ID}`)
        .set("Cookie", `token=${token}`)
        .set("Origin", ORIGIN);

    assert.equal(response.status, 200);

    assert.equal(
        deletion.mock.callCount(),
        1
    );
});


// ==========================================
// TEST 10 - ORIGINE EXTERNE
// ==========================================

test("DELETE /users/:id refuse un cookie avec une origine externe", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await request(app)
        .delete(`/users/${TARGET_ID}`)
        .set("Cookie", `token=${token}`)
        .set("Origin", "https://site-externe.example");

    assert.equal(response.status, 403);

    assert.equal(
        deletion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 11 - ORIGINE ABSENTE
// ==========================================

test("DELETE /users/:id refuse un cookie sans origine", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await request(app)
        .delete(`/users/${TARGET_ID}`)
        .set("Cookie", `token=${token}`);

    assert.equal(response.status, 403);

    assert.equal(
        deletion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 12 - ABSENCE D'AUTHENTIFICATION
// ==========================================

test("DELETE /users/:id refuse une requete non authentifiee", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await request(app)
        .delete(`/users/${TARGET_ID}`);

    assert.equal(response.status, 401);

    assert.equal(
        deletion.mock.callCount(),
        0
    );
});


// ==========================================
// TEST 13 - IDENTIFIANTS TRANSMIS AU SERVICE
// ==========================================

test("DELETE /users/:id transmet les bons identifiants au service", async () => {

    const { app, deletion } = simulateDeletion();

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 200);

    assert.equal(
        deletion.mock.callCount(),
        1
    );

    assert.deepEqual(

        deletion.mock.calls[0].arguments,

        [TARGET_ID, USER_ID]
    );
});


// ==========================================
// TEST 14 - ERREUR MONGODB INATTENDUE
// ==========================================

test("DELETE /users/:id masque les details des erreurs MongoDB", async () => {

    const { app } = simulateDeletion({

        databaseError: new Error(
            "Information technique confidentielle"
        )
    });

    const response = await deleteUserRequest(app);

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {

        error: "Erreur interne du serveur"
    });
});