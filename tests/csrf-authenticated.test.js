"use strict";

const {
    test,
    beforeEach,
    afterEach
} = require("node:test");

const assert = require("node:assert/strict");

const express = require("express");
const request = require("supertest");

const {
    protectAuthenticatedCsrf
} = require("../middlewares/csrf");

// Données fictives
const userId = "507f1f77bcf86cd799439011";

const allowedOrigin = "http://localhost:3000";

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
function creerApplication({
    authenticated = true,
    source = "cookie",
    cookie = false
} = {}) {

    const app = express();

    app.use(express.json());

    // Simulation du middleware d'authentification
    app.use((req, res, next) => {

        req.cookies = cookie
            ? { token: "jeton-fictif" }
            : {};

        if (authenticated) {

            req.user = {
                id: userId
            };

            req.authSource = source;
        }

        next();
    });

    // Application de la protection CSRF
    app.use(protectAuthenticatedCsrf);

    // Route privée fictive
    app.all("/test", (req, res) => {

        res.status(200).json({
            message: "Acces autorise"
        });
    });

    // Gestionnaire d'erreurs
    app.use((error, req, res, next) => {

        res.status(500).json({
            error: "Erreur interne du serveur"
        });
    });

    return app;
}

// TEST 1
test("Un cookie avec une origine autorisee est accepte", async () => {

    const app = creerApplication({
        source: "cookie",
        cookie: true
    });

    const response = await request(app)
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 200);
});

// TEST 2
test("Un cookie avec une origine externe est refuse", async () => {

    const app = creerApplication({
        source: "cookie",
        cookie: true
    });

    const response = await request(app)
        .post("/test")
        .set("Origin", "https://site-externe.example");

    assert.equal(response.status, 403);

    assert.deepEqual(response.body, {
        error: "Origine de la requête non autorisée"
    });
});

// TEST 3
test("Un cookie sans Origin ni Referer est refuse", async () => {

    const app = creerApplication({
        source: "cookie",
        cookie: true
    });

    const response = await request(app)
        .post("/test");

    assert.equal(response.status, 403);
});

// TEST 4
test("Un cookie avec un Referer autorise est accepte", async () => {

    const app = creerApplication({
        source: "cookie",
        cookie: true
    });

    const response = await request(app)
        .post("/test")
        .set(
            "Referer",
            `${allowedOrigin}/dashboard`
        );

    assert.equal(response.status, 200);
});

// TEST 5
test("Un Bearer authentifie sans origine est accepte", async () => {

    const app = creerApplication({
        source: "bearer"
    });

    const response = await request(app)
        .post("/test");

    assert.equal(response.status, 200);
});

// TEST 6
test("Un Bearer authentifie avec une origine externe passe le controle CSRF", async () => {

    const app = creerApplication({
        source: "bearer"
    });

    const response = await request(app)
        .post("/test")
        .set("Origin", "https://site-externe.example");

    assert.equal(response.status, 200);
});

// TEST 7
test("Un Bearer avec un cookie present reste soumis au controle CSRF", async () => {

    const app = creerApplication({
        source: "bearer",
        cookie: true
    });

    const response = await request(app)
        .post("/test");

    assert.equal(response.status, 403);
});

// TEST 8
test("Une requete non authentifiee est refusee", async () => {

    const app = creerApplication({
        authenticated: false
    });

    const response = await request(app)
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 401);

    assert.deepEqual(response.body, {
        error: "Authentification requise"
    });
});

// TEST 9
test("Un simple en-tete Authorization ne contourne pas le CSRF", async () => {

    const app = creerApplication({
        authenticated: false
    });

    const response = await request(app)
        .post("/test")
        .set(
            "Authorization",
            "Bearer jeton-non-verifie"
        );

    assert.equal(response.status, 401);
});

// TEST 10
test("Un mode d'authentification inconnu est refuse", async () => {

    const app = creerApplication({
        source: "inconnu"
    });

    const response = await request(app)
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 401);
});

// TEST 11
test("Une requete GET authentifiee ne necessite pas de controle d'origine", async () => {

    const app = creerApplication({
        source: "cookie",
        cookie: true
    });

    const response = await request(app)
        .get("/test");

    assert.equal(response.status, 200);
});

// TEST 12
test("Une requete GET privee sans authentification est refusee", async () => {

    const app = creerApplication({
        authenticated: false
    });

    const response = await request(app)
        .get("/test");

    assert.equal(response.status, 401);
});