"use strict";

const {
    test,
    beforeEach,
    afterEach
} = require("node:test");

const assert = require("node:assert/strict");

const express = require("express");
const request = require("supertest");
const cookieParser = require("cookie-parser");

const validateTokenRequest =
    require("../middlewares/tokenRequest");

// Origine autorisée
const allowedOrigin = "http://localhost:3000";

// Identifiants fictifs
const identifiants = {
    email: "capitainerie@example.com",
    password: "MotDePasseTest123!"
};

// Sauvegarde des variables d'environnement
let originalEnv;

beforeEach(() => {

    originalEnv = {
        APP_ORIGIN: process.env.APP_ORIGIN,
        NODE_ENV: process.env.NODE_ENV
    };

    process.env.APP_ORIGIN = allowedOrigin;
    process.env.NODE_ENV = "test";
});

afterEach(() => {

    for (const [key, value] of Object.entries(originalEnv)) {

        if (value === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = value;
        }
    }
});

// Création d'une application Express temporaire
function creerApplication() {

    const app = express();

    app.use(express.json({
        limit: "10kb"
    }));

    app.use(express.urlencoded({
        extended: false,
        limit: "10kb"
    }));

    app.use(cookieParser());

    // Route API fictive
    app.post(
        "/api/token",
        validateTokenRequest,
        (req, res) => {

            res.status(200).json({
                message: "Requete autorisee"
            });
        }
    );

    // Gestionnaire d'erreurs
    app.use((error, req, res, next) => {

        res.status(500).json({
            error: "Erreur interne du serveur"
        });
    });

    return app;
}

// TEST 1
test("Une requete JSON sans origine est acceptee", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .send(identifiants);

    assert.equal(response.status, 200);

    assert.deepEqual(response.body, {
        message: "Requete autorisee"
    });
});

// TEST 2
test("Le format JSON avec encodage UTF-8 est accepte", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Content-Type",
            "application/json; charset=utf-8"
        )
        .send(identifiants);

    assert.equal(response.status, 200);
});

// TEST 3
test("Un formulaire URL-encoded est refuse", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .type("form")
        .send(identifiants);

    assert.equal(response.status, 415);

    assert.deepEqual(response.body, {
        error: "Le format application/json est obligatoire"
    });
});

// TEST 4
test("Une requete au format texte brut est refusee", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .type("text")
        .send("contenu fictif");

    assert.equal(response.status, 415);
});

// TEST 5
test("Une requete sans contenu est refusee", async () => {

    const response = await request(creerApplication())
        .post("/api/token");

    assert.equal(response.status, 415);
});

// TEST 6
test("Un cookie d'authentification est refuse", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set("Cookie", "token=jeton-fictif")
        .send(identifiants);

    assert.equal(response.status, 400);

    assert.deepEqual(response.body, {
        error: "Les cookies d'authentification ne sont pas autorisés sur cette route"
    });
});

// TEST 7
test("Un cookie d'authentification vide est refuse", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set("Cookie", "token=")
        .send(identifiants);

    assert.equal(response.status, 400);
});

// TEST 8
test("Un cookie sans rapport avec l'authentification est accepte", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set("Cookie", "theme=dark")
        .send(identifiants);

    assert.equal(response.status, 200);
});

// TEST 9
test("Un en-tete Authorization Bearer est refuse", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Authorization",
            "Bearer jeton-fictif"
        )
        .send(identifiants);

    assert.equal(response.status, 400);

    assert.deepEqual(response.body, {
        error: "L'en-tête Authorization n'est pas autorisé sur cette route"
    });
});

// TEST 10
test("Un en-tete Authorization Basic est refuse", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Authorization",
            "Basic dGVzdDp0ZXN0"
        )
        .send(identifiants);

    assert.equal(response.status, 400);
});

// TEST 11
test("Une origine autorisee est acceptee", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set("Origin", allowedOrigin)
        .send(identifiants);

    assert.equal(response.status, 200);
});

// TEST 12
test("Une origine externe est refusee", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Origin",
            "https://site-externe.example"
        )
        .send(identifiants);

    assert.equal(response.status, 403);

    assert.deepEqual(response.body, {
        error: "Origine de la requête non autorisée"
    });
});

// TEST 13
test("Une origine null est refusee", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set("Origin", "null")
        .send(identifiants);

    assert.equal(response.status, 403);
});

// TEST 14
test("Un Referer autorise est accepte", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Referer",
            `${allowedOrigin}/dashboard`
        )
        .send(identifiants);

    assert.equal(response.status, 200);
});

// TEST 15
test("Un Referer externe est refuse", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Referer",
            "https://site-externe.example/page"
        )
        .send(identifiants);

    assert.equal(response.status, 403);
});

// TEST 16
test("Origin reste prioritaire sur Referer", async () => {

    const response = await request(creerApplication())
        .post("/api/token")
        .set(
            "Origin",
            "https://site-externe.example"
        )
        .set(
            "Referer",
            `${allowedOrigin}/dashboard`
        )
        .send(identifiants);

    assert.equal(response.status, 403);
});