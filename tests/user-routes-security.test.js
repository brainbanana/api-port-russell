"use strict";

const {
    test,
    beforeEach,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const request = require("supertest");
const jwt = require("jsonwebtoken");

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

const originalEnvironment = {

    JWT_SECRET: process.env.JWT_SECRET,

    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,

    APP_ORIGIN: process.env.APP_ORIGIN,

    NODE_ENV: process.env.NODE_ENV
};


// ==========================================
// PREPARATION DES TESTS
// ==========================================

beforeEach(() => {

    process.env.NODE_ENV = "test";

    process.env.JWT_SECRET =
        randomBytes(64).toString("hex");

    process.env.JWT_EXPIRES_IN = "1h";

    process.env.APP_ORIGIN = ORIGIN;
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

function simulateAuthenticatedUser(
    tokenVersion = 0,
    exists = true
) {

    mock.method(User, "findById", () => ({

        select: () => ({

            lean: async () => {

                if (!exists) {

                    return null;
                }

                return {

                    _id: USER_ID,
                    tokenVersion
                };
            }
        })
    }));
}


function simulateUserList() {

    mock.method(User, "find", () => ({

        select: () => ({

            sort: () => ({

                lean: async () => [

                    {
                        _id: USER_ID,
                        name: "Utilisateur Test",
                        email: "utilisateur@example.test",
                        createdAt: new Date(),
                        updatedAt: new Date()
                    }
                ]
            })
        })
    }));
}


// ==========================================
// TEST 1 - COOKIE JWT VALIDE
// ==========================================

test("Un cookie JWT valide autorise GET /users", async () => {

    simulateAuthenticatedUser();

    simulateUserList();

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .get("/users")
        .set("Cookie", `token=${token}`);

    assert.equal(response.status, 200);

    assert.equal(response.body.length, 1);

    assert.equal(response.body[0].id, USER_ID);
});


// ==========================================
// TEST 2 - BEARER JWT VALIDE
// ==========================================

test("Un Bearer JWT valide autorise GET /users", async () => {

    simulateAuthenticatedUser();

    simulateUserList();

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 200);

    assert.equal(response.body.length, 1);
});


// ==========================================
// TEST 3 - JWT EXPIRE
// ==========================================

test("Un JWT expire interdit GET /users", async () => {

    const token = jwt.sign(

        {
            sub: USER_ID,
            tokenVersion: 0
        },

        process.env.JWT_SECRET,

        {
            algorithm: "HS256",
            expiresIn: -10
        }
    );

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 401);
});


// ==========================================
// TEST 4 - JWT REVOQUE
// ==========================================

test("Un JWT revoque interdit GET /users", async () => {

    simulateAuthenticatedUser(1);

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 401);
});


// ==========================================
// TEST 5 - UTILISATEUR SUPPRIME
// ==========================================

test("Un utilisateur supprime ne peut plus acceder aux routes", async () => {

    simulateAuthenticatedUser(0, false);

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 401);
});


// ==========================================
// TEST 6 - DOUBLE AUTHENTIFICATION
// ==========================================

test("Un cookie et un Bearer simultanes sont refuses", async () => {

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .get("/users")
        .set("Cookie", `token=${token}`)
        .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 401);
});


// ==========================================
// TEST 7 - ORIGINE EXTERNE
// ==========================================

test("Un cookie valide avec une origine externe retourne 403", async () => {

    simulateAuthenticatedUser();

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .post("/users")
        .set("Cookie", `token=${token}`)
        .set("Origin", "https://site-externe.example")
        .send({});

    assert.equal(response.status, 403);
});


// ==========================================
// TEST 8 - ORIGINE ABSENTE
// ==========================================

test("Un cookie valide sans origine retourne 403 pour POST", async () => {

    simulateAuthenticatedUser();

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .post("/users")
        .set("Cookie", `token=${token}`)
        .send({});

    assert.equal(response.status, 403);
});


// ==========================================
// TEST 9 - ORIGINE AUTORISEE
// ==========================================

test("Un cookie valide avec une origine autorisee atteint le controleur", async () => {

    simulateAuthenticatedUser();

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .post("/users")
        .set("Cookie", `token=${token}`)
        .set("Origin", ORIGIN)
        .send({});

    assert.equal(response.status, 400);

    assert.equal(

        response.body.error,

        "Le nom, l'adresse e-mail et le mot de passe sont obligatoires"
    );
});


// ==========================================
// TEST 10 - BEARER SANS ORIGINE
// ==========================================

test("Un Bearer valide sans origine atteint le controleur", async () => {

    simulateAuthenticatedUser();

    const token = generateToken(USER_ID, 0);

    const response = await request(app)
        .post("/users")
        .set("Authorization", `Bearer ${token}`)
        .send({});

    assert.equal(response.status, 400);

    assert.equal(

        response.body.error,

        "Le nom, l'adresse e-mail et le mot de passe sont obligatoires"
    );
});