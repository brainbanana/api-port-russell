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

const DATE = new Date("2026-01-01T10:00:00.000Z");

const testUser = {

    _id: TARGET_ID,

    name: "Utilisateur Test",

    email: "utilisateur@example.test",

    password: "hash-fictif-confidentiel",

    tokenVersion: 0,

    __v: 0,

    createdAt: DATE,

    updatedAt: DATE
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
// SIMULATION DE LA RECHERCHE UTILISATEUR
// ==========================================

function simulateUserLookup(
    target = testUser,
    databaseError = null
) {

    mock.method(User, "findById", (id) => ({

        select: () => ({

            lean: async () => {

                // Utilisateur authentifie
                if (id === USER_ID) {

                    return {

                        _id: USER_ID,

                        tokenVersion: 0
                    };
                }

                // Consultation d'un utilisateur
                if (databaseError) {

                    throw databaseError;
                }

                if (id === TARGET_ID) {

                    return target;
                }

                return null;
            }
        })
    }));
}


// ==========================================
// SIMULATION DE LA LISTE DES UTILISATEURS
// ==========================================

function simulateUserList(
    users = [testUser],
    databaseError = null
) {

    mock.method(User, "find", () => ({

        select: () => ({

            sort: () => ({

                lean: async () => {

                    if (databaseError) {

                        throw databaseError;
                    }

                    return users;
                }
            })
        })
    }));
}


// ==========================================
// TEST 1 - LISTE DES UTILISATEURS
// ==========================================

test("GET /users retourne la liste des utilisateurs", async () => {

    simulateUserLookup();

    simulateUserList();

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.ok(Array.isArray(response.body));

    assert.equal(response.body.length, 1);

    assert.equal(response.body[0].id, TARGET_ID);

    assert.equal(
        response.body[0].name,
        testUser.name
    );

    assert.equal(
        response.body[0].email,
        testUser.email
    );
});


// ==========================================
// TEST 2 - LISTE VIDE
// ==========================================

test("GET /users retourne une liste vide si necessaire", async () => {

    simulateUserLookup();

    simulateUserList([]);

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.deepEqual(response.body, []);
});


// ==========================================
// TEST 3 - CONFIDENTIALITE DE LA LISTE
// ==========================================

test("GET /users ne retourne aucune donnee confidentielle", async () => {

    simulateUserLookup();

    simulateUserList();

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.equal(response.body.length, 1);

    assert.deepEqual(

        Object.keys(response.body[0]).sort(),

        PUBLIC_FIELDS
    );
});


// ==========================================
// TEST 4 - CACHE DE LA LISTE
// ==========================================

test("GET /users interdit la mise en cache", async () => {

    simulateUserLookup();

    simulateUserList();

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.equal(

        response.headers["cache-control"],

        "no-store"
    );
});


// ==========================================
// TEST 5 - CONSULTATION INDIVIDUELLE
// ==========================================

test("GET /users/:id retourne un utilisateur existant", async () => {

    simulateUserLookup();

    const response = await request(app)
        .get(`/users/${TARGET_ID}`)
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.equal(response.body.id, TARGET_ID);

    assert.equal(
        response.body.name,
        testUser.name
    );

    assert.equal(
        response.body.email,
        testUser.email
    );

    assert.equal(
        response.body.createdAt,
        DATE.toISOString()
    );
});


// ==========================================
// TEST 6 - IDENTIFIANT INVALIDE
// ==========================================

test("GET /users/:id refuse un identifiant invalide", async () => {

    simulateUserLookup();

    const response = await request(app)
        .get("/users/identifiant-invalide")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 400);

    assert.equal(

        response.body.error,

        "Identifiant utilisateur invalide"
    );
});


// ==========================================
// TEST 7 - UTILISATEUR INTROUVABLE
// ==========================================

test("GET /users/:id retourne 404 si utilisateur introuvable", async () => {

    simulateUserLookup(null);

    const response = await request(app)
        .get(`/users/${TARGET_ID}`)
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 404);

    assert.equal(

        response.body.error,

        "Utilisateur introuvable"
    );
});


// ==========================================
// TEST 8 - CONFIDENTIALITE DE LA FICHE
// ==========================================

test("GET /users/:id exclut les donnees confidentielles", async () => {

    simulateUserLookup();

    const response = await request(app)
        .get(`/users/${TARGET_ID}`)
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.deepEqual(

        Object.keys(response.body).sort(),

        PUBLIC_FIELDS
    );
});


// ==========================================
// TEST 9 - CACHE DE LA FICHE
// ==========================================

test("GET /users/:id interdit la mise en cache", async () => {

    simulateUserLookup();

    const response = await request(app)
        .get(`/users/${TARGET_ID}`)
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.equal(

        response.headers["cache-control"],

        "no-store"
    );
});


// ==========================================
// TEST 10 - AUTHENTIFICATION PAR COOKIE
// ==========================================

test("GET /users/:id accepte un cookie JWT valide", async () => {

    simulateUserLookup();

    const response = await request(app)
        .get(`/users/${TARGET_ID}`)
        .set("Cookie", `token=${token}`);

    assert.equal(response.status, 200);

    assert.equal(response.body.id, TARGET_ID);
});


// ==========================================
// TEST 11 - ERREUR MONGODB SUR LA LISTE
// ==========================================

test("GET /users masque les details des erreurs MongoDB", async () => {

    simulateUserLookup();

    simulateUserList(

        [],

        new Error("Information technique confidentielle")
    );

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {

        error: "Erreur interne du serveur"
    });
});


// ==========================================
// TEST 12 - ERREUR MONGODB SUR LA FICHE
// ==========================================

test("GET /users/:id masque les details des erreurs MongoDB", async () => {

    simulateUserLookup(

        null,

        new Error("Information technique confidentielle")
    );

    const response = await request(app)
        .get(`/users/${TARGET_ID}`)
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {

        error: "Erreur interne du serveur"
    });
});