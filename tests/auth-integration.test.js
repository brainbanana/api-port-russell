"use strict";

const {
    test,
    beforeEach,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const request = require("supertest");

const User = require("../models/user");
const { verifyToken } = require("../services/jwt");

// Configuration fictive
const allowedOrigin = "http://localhost:3000";
const userId = "507f1f77bcf86cd799439011";

const identifiants = {
    email: "capitainerie@example.com",
    password: "MotDePasseTest123!"
};

let originalEnv;
let app;

// Préparation avant chaque test
beforeEach(() => {

    originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        APP_ORIGIN: process.env.APP_ORIGIN,
        JWT_SECRET: process.env.JWT_SECRET,
        JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN
    };

    process.env.NODE_ENV = "test";
    process.env.APP_ORIGIN = allowedOrigin;

    process.env.JWT_SECRET =
        crypto.randomBytes(64).toString("hex");

    process.env.JWT_EXPIRES_IN = "1h";

    // Réinitialisation du serveur et du Rate Limiting
    delete require.cache[
        require.resolve("../server")
    ];

    delete require.cache[
        require.resolve("../routes/auth")
    ];

    delete require.cache[
        require.resolve("../middlewares/rateLimit")
    ];

    // Chargement de notre véritable application
    app = require("../server");
});

// Nettoyage après chaque test
afterEach(() => {

    mock.restoreAll();

    for (const [key, value] of Object.entries(originalEnv)) {

        if (value === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = value;
        }
    }
});

// Simulation d'un utilisateur MongoDB
function simulerUtilisateur(
    passwordValid = true,
    erreur = null
) {

    const utilisateur = {

        _id: userId,
        name: "Capitainerie Russell",
        email: identifiants.email,
        tokenVersion: 0,

        async comparePassword(password) {

            return passwordValid &&
                password === identifiants.password;
        }
    };

    return mock.method(User, "findOne", () => ({

        async select() {

            if (erreur) {
                throw erreur;
            }

            return utilisateur;
        }
    }));
}

// Fonction utilitaire : connexion web
function connexionWeb(body = identifiants) {

    return request(app)
        .post("/login")
        .set("Origin", allowedOrigin)
        .send(body);
}

// Fonction utilitaire : connexion API
function connexionApi(body = identifiants) {

    return request(app)
        .post("/api/token")
        .send(body);
}

// TEST 1
test("La connexion web fonctionne avec des identifiants valides", async () => {

    simulerUtilisateur();

    const response = await connexionWeb();

    assert.equal(response.status, 200);

    assert.equal(
        response.body.message,
        "Connexion réussie"
    );

    assert.equal(
        response.body.user.id,
        userId
    );

    assert.equal(
        response.body.user.password,
        undefined
    );
});

// TEST 2
test("La connexion web genere un cookie HttpOnly et SameSite Strict", async () => {

    simulerUtilisateur();

    const response = await connexionWeb();

    assert.equal(response.status, 200);

    const cookie = response.headers["set-cookie"][0];

    assert.match(cookie, /^token=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.match(cookie, /Path=\//i);

    assert.equal(
        response.headers["cache-control"],
        "no-store"
    );
});

// TEST 3
test("Le cookie de connexion contient un JWT valide", async () => {

    simulerUtilisateur();

    const response = await connexionWeb();

    assert.equal(response.status, 200);

    const cookie = response.headers["set-cookie"][0];

    const token = decodeURIComponent(
        cookie.split(";")[0].slice("token=".length)
    );

    const payload = verifyToken(token);

    assert.equal(payload.sub, userId);

    assert.equal(
        payload.exp - payload.iat,
        3600
    );
});

// TEST 4
test("La connexion web sans origine est refusee", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/login")
        .send(identifiants);

    assert.equal(response.status, 403);

    assert.equal(
        recherche.mock.callCount(),
        0
    );

    assert.equal(
        response.headers["set-cookie"],
        undefined
    );
});

// TEST 5
test("La connexion web depuis une origine externe est refusee", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/login")
        .set("Origin", "https://site-externe.example")
        .send(identifiants);

    assert.equal(response.status, 403);

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 6
test("Un mauvais mot de passe interdit la connexion web", async () => {

    simulerUtilisateur(false);

    const response = await connexionWeb({

        email: identifiants.email,
        password: "MauvaisMotDePasse"
    });

    assert.equal(response.status, 401);

    assert.deepEqual(response.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(
        response.headers["set-cookie"],
        undefined
    );
});

// TEST 7
test("La connexion API fonctionne avec des identifiants valides", async () => {

    simulerUtilisateur();

    const response = await connexionApi();

    assert.equal(response.status, 200);

    assert.equal(
        response.body.message,
        "Connexion réussie"
    );

    assert.equal(
        response.body.token_type,
        "Bearer"
    );

    assert.equal(
        typeof response.body.access_token,
        "string"
    );

    assert.equal(
        response.body.user.password,
        undefined
    );
});

// TEST 8
test("La connexion API retourne un JWT Bearer valide", async () => {

    simulerUtilisateur();

    const response = await connexionApi();

    assert.equal(response.status, 200);

    const payload = verifyToken(
        response.body.access_token
    );

    assert.equal(payload.sub, userId);

    assert.equal(
        payload.exp - payload.iat,
        3600
    );
});

// TEST 9
test("La connexion API ne genere aucun cookie", async () => {

    simulerUtilisateur();

    const response = await connexionApi();

    assert.equal(response.status, 200);

    assert.equal(
        response.headers["set-cookie"],
        undefined
    );

    assert.equal(
        response.headers["cache-control"],
        "no-store"
    );

    assert.equal(
        response.headers.pragma,
        "no-cache"
    );
});

// TEST 10
test("La connexion API refuse un format autre que JSON", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/api/token")
        .type("form")
        .send(identifiants);

    assert.equal(response.status, 415);

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 11
test("La connexion API refuse un cookie d'authentification", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/api/token")
        .set("Cookie", "token=jeton-fictif")
        .send(identifiants);

    assert.equal(response.status, 400);

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 12
test("La connexion API refuse un en-tete Authorization", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/api/token")
        .set("Authorization", "Bearer jeton-fictif")
        .send(identifiants);

    assert.equal(response.status, 400);

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 13
test("La connexion API refuse une origine externe", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/api/token")
        .set("Origin", "https://site-externe.example")
        .send(identifiants);

    assert.equal(response.status, 403);

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 14
test("La deconnexion supprime le cookie d'authentification", async () => {

    const response = await request(app)
        .post("/logout")
        .set("Origin", allowedOrigin)
        .set("Cookie", "token=jeton-fictif");

    assert.equal(response.status, 200);

    assert.equal(
        response.body.message,
        "Déconnexion réussie"
    );

    const cookie = response.headers["set-cookie"][0];

    assert.match(cookie, /^token=;/);
    assert.match(cookie, /Expires=/i);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);

    assert.equal(
        response.headers["cache-control"],
        "no-store"
    );
});

// TEST 15
test("Une deconnexion depuis une origine externe est refusee", async () => {

    const response = await request(app)
        .post("/logout")
        .set("Origin", "https://site-externe.example")
        .set("Cookie", "token=jeton-fictif");

    assert.equal(response.status, 403);

    assert.equal(
        response.headers["set-cookie"],
        undefined
    );
});

// TEST 16
test("Le serveur refuse les donnees JSON malformees", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/api/token")
        .set("Content-Type", "application/json")
        .send('{"email":');

    assert.equal(response.status, 400);

    assert.deepEqual(response.body, {
        error: "Les données envoyées sont invalides"
    });

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 17
test("Le serveur refuse les donnees depassant 10 Ko", async () => {

    const recherche = simulerUtilisateur();

    const response = await request(app)
        .post("/api/token")
        .send({

            email: identifiants.email,
            password: "a".repeat(11000)
        });

    assert.equal(response.status, 413);

    assert.deepEqual(response.body, {
        error: "La taille des données envoyées est trop importante"
    });

    assert.equal(
        recherche.mock.callCount(),
        0
    );
});

// TEST 18
test("Une erreur MongoDB ne divulgue aucune information sensible", async () => {

    simulerUtilisateur(
        true,
        new Error("Information confidentielle simulee")
    );

    const response = await connexionApi();

    assert.equal(response.status, 500);

    assert.deepEqual(response.body, {
        error: "Erreur interne du serveur"
    });

    assert.equal(
        response.body.stack,
        undefined
    );

    assert.equal(
        response.body.access_token,
        undefined
    );

    assert.equal(
        response.headers["set-cookie"],
        undefined
    );
});

// TEST 19
test("Les routes d'authentification beneficient des en-tetes de securite", async () => {

    simulerUtilisateur();

    const response = await connexionApi();

    assert.equal(response.status, 200);

    assert.equal(
        response.headers["x-powered-by"],
        undefined
    );

    assert.equal(
        response.headers["x-content-type-options"],
        "nosniff"
    );

    assert.ok(
        response.headers["content-security-policy"]
    );

    assert.equal(
        response.headers["referrer-policy"],
        "no-referrer"
    );
});

// TEST 20
test("Le Rate Limiting est commun aux connexions web et API", async () => {

    const recherche = simulerUtilisateur(false);

    // Trois tentatives web incorrectes
    for (let i = 0; i < 3; i++) {

        const response = await connexionWeb();

        assert.equal(response.status, 401);
    }

    // Deux tentatives API incorrectes
    for (let i = 0; i < 2; i++) {

        const response = await connexionApi();

        assert.equal(response.status, 401);
    }

    // Sixième tentative : blocage
    const response = await connexionApi();

    assert.equal(response.status, 429);

    assert.deepEqual(response.body, {
        error: "Trop de tentatives de connexion. Veuillez réessayer plus tard."
    });

    // La sixième tentative ne doit pas atteindre MongoDB
    assert.equal(
        recherche.mock.callCount(),
        5
    );

    assert.ok(
        Number(response.headers["retry-after"]) > 0
    );
});