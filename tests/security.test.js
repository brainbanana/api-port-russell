"use strict";

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const express = require("express");
const request = require("supertest");

const configureSecurity = require("../middlewares/security");

// Sauvegarde de l'environnement
let originalNodeEnv;

beforeEach(() => {
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
});

afterEach(() => {
    if (originalNodeEnv === undefined) {
        delete process.env.NODE_ENV;
    } else {
        process.env.NODE_ENV = originalNodeEnv;
    }
});

// Création d'une application Express temporaire
function creerApplication() {

    const app = express();

    configureSecurity(app);

    app.get("/test", (req, res) => {
        res.status(200).json({
            message: "Configuration de securite active"
        });
    });

    app.get("/test-cookies", (req, res) => {
        res.status(200).json({
            cookies: req.cookies
        });
    });

    return app;
}

// TEST 1
test("L'application repond correctement", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(response.status, 200);
});

// TEST 2
test("L'identification du serveur Express est masquee", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(
        response.headers["x-powered-by"],
        undefined
    );
});

// TEST 3
test("La Content Security Policy est active", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.ok(
        response.headers["content-security-policy"]
    );
});

// TEST 4
test("Les scripts sont limites a notre propre site", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.match(
        response.headers["content-security-policy"],
        /script-src 'self'(?:;|$)/
    );
});

// TEST 5
test("Les styles sont limites a notre propre site", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.match(
        response.headers["content-security-policy"],
        /style-src 'self'(?:;|$)/
    );
});

// TEST 6
test("L'integration dans une iframe est interdite", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.match(
        response.headers["content-security-policy"],
        /frame-ancestors 'none'/
    );
});

// TEST 7
test("La protection contre le MIME sniffing est active", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(
        response.headers["x-content-type-options"],
        "nosniff"
    );
});

// TEST 8
test("La protection X-Frame-Options est active", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(
        response.headers["x-frame-options"],
        "SAMEORIGIN"
    );
});

// TEST 9
test("La politique de confidentialite du referent est active", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(
        response.headers["referrer-policy"],
        "no-referrer"
    );
});

// TEST 10
test("HSTS est desactive hors production", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.equal(
        response.headers["strict-transport-security"],
        undefined
    );
});

// TEST 11
test("HSTS est active en production", async () => {
    process.env.NODE_ENV = "production";

    const response = await request(creerApplication())
        .get("/test");

    assert.match(
        response.headers["strict-transport-security"],
        /max-age=31536000/
    );

    assert.match(
        response.headers["strict-transport-security"],
        /includeSubDomains/i
    );
});

// TEST 12
test("La mise a niveau HTTPS est desactivee hors production", async () => {
    const response = await request(creerApplication())
        .get("/test");

    assert.doesNotMatch(
        response.headers["content-security-policy"],
        /upgrade-insecure-requests/
    );
});

// TEST 13
test("La mise a niveau HTTPS est activee en production", async () => {
    process.env.NODE_ENV = "production";

    const response = await request(creerApplication())
        .get("/test");

    assert.match(
        response.headers["content-security-policy"],
        /upgrade-insecure-requests/
    );
});

// TEST 14
test("Cookie-parser lit correctement un cookie", async () => {
    const response = await request(creerApplication())
        .get("/test-cookies")
        .set("Cookie", "token=jeton-fictif");

    assert.equal(response.status, 200);

    assert.equal(
        response.body.cookies.token,
        "jeton-fictif"
    );
});

// TEST 15
test("Cookie-parser fonctionne sans cookie", async () => {
    const response = await request(creerApplication())
        .get("/test-cookies");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.cookies, {});
});

// TEST 16
test("Cookie-parser peut lire plusieurs cookies", async () => {
    const response = await request(creerApplication())
        .get("/test-cookies")
        .set("Cookie", "token=jeton-fictif; theme=clair");

    assert.deepEqual(response.body.cookies, {
        token: "jeton-fictif",
        theme: "clair"
    });
});