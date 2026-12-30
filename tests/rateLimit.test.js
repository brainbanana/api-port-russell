"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const express = require("express");
const request = require("supertest");

// Création d'une application Express temporaire
function creerApplication() {

    // Nouveau middleware pour isoler les compteurs
    // entre les différents tests
    const modulePath = require.resolve(
        "../middlewares/rateLimit"
    );

    delete require.cache[modulePath];

    const loginLimiter = require(modulePath);

    const app = express();

    app.use(express.json());

    // Simulation de la route de connexion
    app.post("/login", loginLimiter, (req, res) => {

        if (req.body?.password === "mot-de-passe-test") {
            return res.status(200).json({
                message: "Connexion reussie"
            });
        }

        return res.status(401).json({
            error: "Identifiants incorrects"
        });
    });

    // Route non concernée par le Rate Limiting
    app.get("/health", (req, res) => {
        res.status(200).json({
            status: "ok"
        });
    });

    return app;
}

// Simulation d'une connexion échouée
function connexionEchouee(app) {

    return request(app)
        .post("/login")
        .send({
            email: "test@example.com",
            password: "mot-de-passe-incorrect"
        });
}

// Simulation d'une connexion réussie
function connexionReussie(app) {

    return request(app)
        .post("/login")
        .send({
            email: "test@example.com",
            password: "mot-de-passe-test"
        });
}

// TEST 1
test("La premiere tentative atteint le controleur", async () => {

    const app = creerApplication();

    const response = await connexionEchouee(app);

    assert.equal(response.status, 401);
});

// TEST 2
test("Les cinq premieres tentatives sont autorisees", async () => {

    const app = creerApplication();

    for (let i = 0; i < 5; i++) {

        const response = await connexionEchouee(app);

        assert.equal(response.status, 401);
    }
});

// TEST 3
test("La sixieme tentative est bloquee", async () => {

    const app = creerApplication();

    for (let i = 0; i < 5; i++) {
        await connexionEchouee(app);
    }

    const response = await connexionEchouee(app);

    assert.equal(response.status, 429);
});

// TEST 4
test("Le message de limitation est correct", async () => {

    const app = creerApplication();

    for (let i = 0; i < 5; i++) {
        await connexionEchouee(app);
    }

    const response = await connexionEchouee(app);

    assert.deepEqual(response.body, {
        error: "Trop de tentatives de connexion. Veuillez réessayer plus tard."
    });
});

// TEST 5
test("Les en-tetes RateLimit sont presents", async () => {

    const app = creerApplication();

    const response = await connexionEchouee(app);

    assert.ok(response.headers["ratelimit"]);

    assert.ok(response.headers["ratelimit-policy"]);
});

// TEST 6
test("Les anciens en-tetes RateLimit sont desactives", async () => {

    const app = creerApplication();

    const response = await connexionEchouee(app);

    assert.equal(
        response.headers["x-ratelimit-limit"],
        undefined
    );

    assert.equal(
        response.headers["x-ratelimit-remaining"],
        undefined
    );

    assert.equal(
        response.headers["x-ratelimit-reset"],
        undefined
    );
});

// TEST 7
test("Retry-After indique le delai avant une nouvelle tentative", async () => {

    const app = creerApplication();

    for (let i = 0; i < 5; i++) {
        await connexionEchouee(app);
    }

    const response = await connexionEchouee(app);

    const retryAfter = Number(
        response.headers["retry-after"]
    );

    assert.equal(response.status, 429);

    assert.ok(Number.isInteger(retryAfter));

    assert.ok(retryAfter > 0);

    assert.ok(retryAfter <= 900);
});

// TEST 8
test("Les connexions reussies ne sont pas comptabilisees", async () => {

    const app = creerApplication();

    for (let i = 0; i < 10; i++) {

        const response = await connexionReussie(app);

        assert.equal(response.status, 200);
    }

    const response = await connexionEchouee(app);

    assert.equal(response.status, 401);
});

// TEST 9
test("Une connexion reussie ne supprime pas les echecs precedents", async () => {

    const app = creerApplication();

    for (let i = 0; i < 4; i++) {

        const response = await connexionEchouee(app);

        assert.equal(response.status, 401);
    }

    const success = await connexionReussie(app);

    assert.equal(success.status, 200);

    const cinquiemeEchec = await connexionEchouee(app);

    assert.equal(cinquiemeEchec.status, 401);

    const sixiemeEchec = await connexionEchouee(app);

    assert.equal(sixiemeEchec.status, 429);
});

// TEST 10
test("Les autres routes restent accessibles apres le blocage", async () => {

    const app = creerApplication();

    for (let i = 0; i < 5; i++) {
        await connexionEchouee(app);
    }

    const blocked = await connexionEchouee(app);

    assert.equal(blocked.status, 429);

    const response = await request(app)
        .get("/health");

    assert.equal(response.status, 200);

    assert.deepEqual(response.body, {
        status: "ok"
    });
});