"use strict";

const { test, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const User = require("../models/user");
const { login, logout } = require("../controllers/auth");
const { verifyToken } = require("../services/jwt");

// Données fictives réservées aux tests
const userId = "507f1f77bcf86cd799439011";
const testSecret = crypto.randomBytes(64).toString("hex");

const credentials = {
    email: "capitainerie@example.com",
    password: "MotDePasseTest123!"
};

// Sauvegarde des variables d'environnement
let originalEnv;

beforeEach(() => {
    originalEnv = {
        JWT_SECRET: process.env.JWT_SECRET,
        JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,
        NODE_ENV: process.env.NODE_ENV
    };

    process.env.JWT_SECRET = testSecret;
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.NODE_ENV = "test";
});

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

// Simulation des objets Express
function creerContexte(body) {
    const req = { body };

    const resultat = {
        statusCode: null,
        body: null,
        cookie: null,
        clearedCookie: null,
        headers: {},
        nextCalled: false,
        nextError: null
    };

    const res = {
        status(code) {
            resultat.statusCode = code;
            return this;
        },

        json(body) {
            resultat.body = body;
            return this;
        },

        cookie(name, value, options) {
            resultat.cookie = { name, value, options };
            return this;
        },

        clearCookie(name, options) {
            resultat.clearedCookie = { name, options };
            return this;
        },

        set(name, value) {
            resultat.headers[name] = value;
            return this;
        }
    };

    function next(error) {
        resultat.nextCalled = true;
        resultat.nextError = error || null;
    }

    return { req, res, next, resultat };
}

// Création d'un utilisateur fictif
function creerUtilisateur(passwordValid = true) {
    return {
        _id: userId,
        name: "Capitainerie Russell",
        email: credentials.email,
        password: "hachage-fictif",
        tokenVersion: 0,

        async comparePassword(password) {
            return passwordValid &&
                password === credentials.password;
        }
    };
}

// Simulation d'une recherche MongoDB
function simulerRecherche(user) {
    return mock.method(User, "findOne", () => ({
        async select() {
            return user;
        }
    }));
}

// TEST 1
test("Une connexion valide est acceptee", async () => {
    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 200);
    assert.equal(c.resultat.body.message, "Connexion réussie");
    assert.equal(c.resultat.body.user.id, userId);
    assert.equal(c.resultat.nextCalled, false);
});

// TEST 2
test("Une adresse email absente est refusee", async () => {
    const c = creerContexte({
        password: credentials.password
    });

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 400);
    assert.equal(c.resultat.cookie, null);
});

// TEST 3
test("Un mot de passe absent est refuse", async () => {
    const c = creerContexte({
        email: credentials.email
    });

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 400);
    assert.equal(c.resultat.cookie, null);
});

// TEST 4
test("Une adresse email invalide est refusee", async () => {
    const c = creerContexte({
        email: "adresse-invalide",
        password: credentials.password
    });

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 400);
});

// TEST 5
test("Un mot de passe de plus de 72 octets est refuse", async () => {
    const c = creerContexte({
        email: credentials.email,
        password: "a".repeat(73)
    });

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 400);
});

// TEST 6
test("Un utilisateur inconnu est refuse", async () => {
    simulerRecherche(null);

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 401);
    assert.equal(
        c.resultat.body.error,
        "Identifiants incorrects"
    );
    assert.equal(c.resultat.cookie, null);
});

// TEST 7
test("Un mot de passe incorrect est refuse", async () => {
    simulerRecherche(creerUtilisateur(false));

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.statusCode, 401);
    assert.equal(
        c.resultat.body.error,
        "Identifiants incorrects"
    );
    assert.equal(c.resultat.cookie, null);
});

// TEST 8
test("L'adresse email est correctement normalisee", async () => {
    const recherche = simulerRecherche(creerUtilisateur());

    const c = creerContexte({
        email: "  CAPITAINERIE@EXAMPLE.COM  ",
        password: credentials.password
    });

    await login(c.req, c.res, c.next);

    assert.deepEqual(
        recherche.mock.calls[0].arguments[0],
        { email: credentials.email }
    );

    assert.equal(c.resultat.statusCode, 200);
});

// TEST 9
test("Le cookie contient un JWT valide", async () => {
    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.cookie.name, "token");

    const payload = verifyToken(c.resultat.cookie.value);

    assert.equal(payload.sub, userId);
});

// TEST 10
test("Le cookie possede les protections attendues", async () => {
    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    const options = c.resultat.cookie.options;

    assert.equal(options.httpOnly, true);
    assert.equal(options.sameSite, "strict");
    assert.equal(options.path, "/");
    assert.equal(options.secure, false);
});

// TEST 11
test("Le cookie impose HTTPS en production", async () => {
    process.env.NODE_ENV = "production";

    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.cookie.options.secure, true);
});

// TEST 12
test("La duree du cookie correspond a celle du JWT", async () => {
    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    const avant = Date.now();

    await login(c.req, c.res, c.next);

    const apres = Date.now();
    const payload = verifyToken(c.resultat.cookie.value);
    const maxAge = c.resultat.cookie.options.maxAge;

    assert.ok(maxAge > 0);
    assert.ok(maxAge <= 3600000);
    assert.ok(maxAge <= payload.exp * 1000 - avant);
    assert.ok(maxAge >= payload.exp * 1000 - apres);
});

// TEST 13
test("La reponse ne contient aucune donnee confidentielle", async () => {
    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.deepEqual(c.resultat.body, {
        message: "Connexion réussie",
        user: {
            id: userId,
            name: "Capitainerie Russell",
            email: credentials.email
        }
    });
});

// TEST 14
test("La reponse de connexion ne peut pas etre mise en cache", async () => {
    simulerRecherche(creerUtilisateur());

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(
        c.resultat.headers["Cache-Control"],
        "no-store"
    );
});

// TEST 15
test("Une erreur MongoDB est transmise a Express", async () => {
    const erreur = new Error("Erreur MongoDB simulee");

    mock.method(User, "findOne", () => ({
        async select() {
            throw erreur;
        }
    }));

    const c = creerContexte(credentials);

    await login(c.req, c.res, c.next);

    assert.equal(c.resultat.nextCalled, true);
    assert.equal(c.resultat.nextError, erreur);
    assert.equal(c.resultat.cookie, null);
});

// TEST 16
test("La deconnexion supprime le cookie", () => {
    const c = creerContexte();

    logout(c.req, c.res);

    assert.equal(c.resultat.statusCode, 200);
    assert.equal(
        c.resultat.body.message,
        "Déconnexion réussie"
    );
    assert.equal(c.resultat.clearedCookie.name, "token");
});

// TEST 17
test("La suppression du cookie conserve les options de securite", () => {
    process.env.NODE_ENV = "production";

    const c = creerContexte();

    logout(c.req, c.res);

    assert.deepEqual(c.resultat.clearedCookie.options, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/"
    });
});

// TEST 18
test("La reponse de deconnexion ne peut pas etre mise en cache", () => {
    const c = creerContexte();

    logout(c.req, c.res);

    assert.equal(
        c.resultat.headers["Cache-Control"],
        "no-store"
    );
});