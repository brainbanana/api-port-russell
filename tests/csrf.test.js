"use strict";

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const express = require("express");
const request = require("supertest");

const protectCsrf = require("../middlewares/csrf");

// Origine autorisée pour les tests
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
function creerApplication() {

    const app = express();

    app.use(protectCsrf);

    app.all("/test", (req, res) => {
        res.status(200).json({
            message: "Requete autorisee"
        });
    });

    // Gestion des erreurs internes
    app.use((error, req, res, next) => {
        res.status(500).json({
            error: "Erreur interne du serveur"
        });
    });

    return app;
}

// TEST 1
test("Une requete GET sans origine est autorisee", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(response.status, 200);
});

// TEST 2
test("Une requete HEAD sans origine est autorisee", async () => {
    const response = await request(creerApplication())
        .head("/test");

    assert.equal(response.status, 200);
});

// TEST 3
test("Une requete OPTIONS sans origine est autorisee", async () => {
    const response = await request(creerApplication())
        .options("/test");

    assert.equal(response.status, 200);
});

// TEST 4
test("Une requete POST avec une origine valide est autorisee", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 200);
});

// TEST 5
test("Une requete PUT avec une origine valide est autorisee", async () => {
    const response = await request(creerApplication())
        .put("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 200);
});

// TEST 6
test("Une requete PATCH avec une origine valide est autorisee", async () => {
    const response = await request(creerApplication())
        .patch("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 200);
});

// TEST 7
test("Une requete DELETE avec une origine valide est autorisee", async () => {
    const response = await request(creerApplication())
        .delete("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 200);
});

// TEST 8
test("Une requete POST sans origine est refusee", async () => {
    const response = await request(creerApplication())
        .post("/test");

    assert.equal(response.status, 403);

    assert.equal(
        response.body.error,
        "Origine de la requête non autorisée"
    );
});

// TEST 9
test("Une origine externe est refusee", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", "https://site-externe.example");

    assert.equal(response.status, 403);
});

// TEST 10
test("Une origine null est refusee", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", "null");

    assert.equal(response.status, 403);
});

// TEST 11
test("Une origine utilisant un autre port est refusee", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", "http://localhost:4000");

    assert.equal(response.status, 403);
});

// TEST 12
test("Un protocole different est refuse", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", "https://localhost:3000");

    assert.equal(response.status, 403);
});

// TEST 13
test("Un Referer valide est accepte en absence d'Origin", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Referer", `${allowedOrigin}/dashboard`);

    assert.equal(response.status, 200);
});

// TEST 14
test("Un Referer externe est refuse", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Referer", "https://site-externe.example/page");

    assert.equal(response.status, 403);
});

// TEST 15
test("Un Referer mal forme est refuse", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Referer", "adresse-invalide");

    assert.equal(response.status, 403);
});

// TEST 16
test("Origin est prioritaire sur Referer", async () => {
    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", "https://site-externe.example")
        .set("Referer", `${allowedOrigin}/dashboard`);

    assert.equal(response.status, 403);
});

// TEST 17
test("Une variable APP_ORIGIN absente provoque une erreur interne", async () => {
    delete process.env.APP_ORIGIN;

    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 500);
});

// TEST 18
test("Une variable APP_ORIGIN invalide est refusee", async () => {
    process.env.APP_ORIGIN = "adresse-invalide";

    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 500);
});

// TEST 19
test("Une origine contenant un chemin est invalide", async () => {
    process.env.APP_ORIGIN = `${allowedOrigin}/dashboard`;

    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 500);
});

// TEST 20
test("HTTP est refuse dans la configuration de production", async () => {
    process.env.NODE_ENV = "production";

    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", allowedOrigin);

    assert.equal(response.status, 500);
});

// TEST 21
test("Une origine HTTPS valide est acceptee en production", async () => {
    process.env.NODE_ENV = "production";
    process.env.APP_ORIGIN = "https://port-russell.example";

    const response = await request(creerApplication())
        .post("/test")
        .set("Origin", process.env.APP_ORIGIN);

    assert.equal(response.status, 200);
});

// TEST 22
test("Les details des erreurs internes ne sont pas exposes", async () => {
    delete process.env.APP_ORIGIN;

    const response = await request(creerApplication())
        .post("/test");

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {
        error: "Erreur interne du serveur"
    });
});