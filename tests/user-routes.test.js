"use strict";

const {
    test,
    before,
    after
} = require("node:test");

const assert = require("node:assert/strict");
const request = require("supertest");
const { randomBytes } = require("node:crypto");

const app = require("../server");


// ==========================================
// CONFIGURATION DE L'ENVIRONNEMENT DE TEST
// ==========================================

const originalJwtSecret = process.env.JWT_SECRET;

before(() => {

    process.env.JWT_SECRET =
        randomBytes(64).toString("hex");
});

after(() => {

    if (originalJwtSecret === undefined) {

        delete process.env.JWT_SECRET;

    } else {

        process.env.JWT_SECRET = originalJwtSecret;
    }
});


// ==========================================
// IDENTIFIANT UTILISATEUR FICTIF
// ==========================================

const USER_ID = "507f1f77bcf86cd799439011";


// ==========================================
// PROTECTION DES ROUTES UTILISATEURS
// ==========================================


// TEST 1 - Consultation de la liste

test("GET /users sans authentification retourne 401", async () => {

    const response = await request(app)
        .get("/users");

    assert.equal(response.status, 401);
});


// TEST 2 - Consultation d'un utilisateur

test("GET /users/:id sans authentification retourne 401", async () => {

    const response = await request(app)
        .get(`/users/${USER_ID}`);

    assert.equal(response.status, 401);
});


// TEST 3 - Creation d'un utilisateur

test("POST /users sans authentification retourne 401", async () => {

    const response = await request(app)
        .post("/users")
        .send({

            name: "Utilisateur Test",
            email: "utilisateur@example.test",
            password: "MotDePasseFictif123!"
        });

    assert.equal(response.status, 401);
});


// TEST 4 - Modification d'un utilisateur

test("PUT /users/:id sans authentification retourne 401", async () => {

    const response = await request(app)
        .put(`/users/${USER_ID}`)
        .send({

            name: "Utilisateur Modifie",
            email: "modification@example.test"
        });

    assert.equal(response.status, 401);
});


// TEST 5 - Suppression d'un utilisateur

test("DELETE /users/:id sans authentification retourne 401", async () => {

    const response = await request(app)
        .delete(`/users/${USER_ID}`);

    assert.equal(response.status, 401);
});


// ==========================================
// VERIFICATIONS COMPLEMENTAIRES
// ==========================================


// TEST 6 - Identifiant invalide sans authentification

test("Un identifiant invalide sans authentification retourne 401", async () => {

    const response = await request(app)
        .get("/users/identifiant-invalide");

    assert.equal(response.status, 401);
});


// TEST 7 - Cookie JWT invalide

test("Un cookie JWT invalide interdit l'acces aux utilisateurs", async () => {

    const response = await request(app)
        .get("/users")
        .set("Cookie", "token=jeton-invalide");

    assert.equal(response.status, 401);
});


// TEST 8 - Bearer JWT invalide

test("Un Bearer invalide interdit l'acces aux utilisateurs", async () => {

    const response = await request(app)
        .get("/users")
        .set("Authorization", "Bearer jeton-invalide");

    assert.equal(response.status, 401);
});


// TEST 9 - Absence de donnees confidentielles

test("Une requete non authentifiee ne retourne aucune donnee utilisateur", async () => {

    const response = await request(app)
        .get("/users");

    assert.equal(response.status, 401);

    assert.equal(
        typeof response.body.error,
        "string"
    );

    assert.deepEqual(
        Object.keys(response.body),
        ["error"]
    );
});


// TEST 10 - Origine autorisee sans authentification

test("Une origine autorisee ne remplace pas l'authentification", async () => {

    const response = await request(app)
        .post("/users")
        .set("Origin", "http://localhost:3000")
        .send({

            name: "Utilisateur Test",
            email: "utilisateur@example.test",
            password: "MotDePasseFictif123!"
        });

    assert.equal(response.status, 401);
});