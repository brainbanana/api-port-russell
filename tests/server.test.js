"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const app = require("../server");

// Test 1 : route d'accueil
test("GET / retourne un message de bienvenue", async () => {
    const response = await request(app).get("/");

    assert.equal(response.status, 200);

    assert.deepEqual(response.body, {
        message: "Bienvenue sur l'API du Port de Plaisance Russell"
    });
});

// Test 2 : état du serveur
test("GET /api/health confirme le fonctionnement du serveur", async () => {
    const response = await request(app).get("/api/health");

    assert.equal(response.status, 200);

    assert.deepEqual(response.body, {
        status: "ok",
        message: "Le serveur fonctionne correctement"
    });
});

// Test 3 : route inexistante
test("Une route inexistante retourne une erreur 404", async () => {
    const response = await request(app).get("/test-erreur");

    assert.equal(response.status, 404);

    assert.deepEqual(response.body, {
        error: "Route introuvable"
    });
});

// Test 4 : désactivation de X-Powered-By
test("Le serveur ne divulgue pas l'en-tête X-Powered-By", async () => {
    const response = await request(app).get("/");

    assert.equal(response.headers["x-powered-by"], undefined);
});

// Test 5 : format JSON des réponses
test("La route de vérification retourne du JSON", async () => {
    const response = await request(app).get("/api/health");

    assert.match(
        response.headers["content-type"],
        /^application\/json/
    );
});