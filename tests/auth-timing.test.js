"use strict";

const {
    test,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");

const User = require("../models/user");

const {
    login,
    loginApi
} = require("../controllers/auth");

// Identifiants fictifs
const identifiants = {
    email: "capitainerie@example.com",
    password: "MotDePasseTest123!"
};

// Restauration des fonctions simulées
afterEach(() => {

    mock.restoreAll();
});

// Simulation de MongoDB
function simulerMongoDB(utilisateur = null) {

    return mock.method(User, "findOne", () => ({

        async select() {

            return utilisateur;
        }
    }));
}

// Simulation des objets Express
function creerContexte(body = identifiants) {

    const req = {
        body
    };

    const res = {

        statusCode: null,
        body: null,
        headers: {},
        cookies: [],

        status(code) {

            this.statusCode = code;
            return this;
        },

        json(data) {

            this.body = data;
            return this;
        },

        set(name, value) {

            this.headers[name.toLowerCase()] = value;
            return this;
        },

        cookie(name, value, options) {

            this.cookies.push({
                name,
                value,
                options
            });

            return this;
        }
    };

    const next = mock.fn();

    return { req, res, next };
}

// TEST 1
test("La connexion web execute une comparaison fictive pour un utilisateur inconnu", async () => {

    simulerMongoDB(null);

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => false
    );

    const { req, res, next } = creerContexte();

    await login(req, res, next);

    assert.equal(comparaison.mock.callCount(), 1);

    assert.equal(
        comparaison.mock.calls[0].arguments[0],
        identifiants.password
    );

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(next.mock.callCount(), 0);
});

// TEST 2
test("La connexion API execute une comparaison fictive pour un utilisateur inconnu", async () => {

    simulerMongoDB(null);

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => false
    );

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(comparaison.mock.callCount(), 1);

    assert.equal(
        comparaison.mock.calls[0].arguments[0],
        identifiants.password
    );

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(next.mock.callCount(), 0);
});

// TEST 3
test("Le hash fictif respecte le format bcrypt et utilise un cout de 12", async () => {

    simulerMongoDB(null);

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => false
    );

    const { req, res, next } = creerContexte();

    await login(req, res, next);

    assert.equal(comparaison.mock.callCount(), 1);

    const hash =
        comparaison.mock.calls[0].arguments[1];

    assert.equal(typeof hash, "string");

    assert.equal(hash.length, 60);

    assert.match(
        hash,
        /^\$2[ab]\$12\$[./A-Za-z0-9]{53}$/
    );

    assert.equal(bcrypt.getRounds(hash), 12);

    assert.equal(res.statusCode, 401);
});

// TEST 4
test("Une comparaison fictive positive ne permet pas la connexion web", async () => {

    simulerMongoDB(null);

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => true
    );

    const { req, res, next } = creerContexte();

    await login(req, res, next);

    assert.equal(comparaison.mock.callCount(), 1);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(res.cookies.length, 0);
    assert.equal(res.body.access_token, undefined);
    assert.equal(next.mock.callCount(), 0);
});

// TEST 5
test("Une comparaison fictive positive ne permet pas la connexion API", async () => {

    simulerMongoDB(null);

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => true
    );

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(comparaison.mock.callCount(), 1);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(res.body.access_token, undefined);
    assert.equal(res.cookies.length, 0);
    assert.equal(next.mock.callCount(), 0);
});

// TEST 6
test("Un utilisateur existant utilise uniquement sa propre comparaison de mot de passe", async () => {

    const comparaisonUtilisateur =
        mock.fn(async () => false);

    const utilisateur = {

        _id: "507f1f77bcf86cd799439011",
        name: "Capitainerie Russell",
        email: identifiants.email,

        comparePassword: comparaisonUtilisateur
    };

    simulerMongoDB(utilisateur);

    const comparaisonFictive = mock.method(
        bcrypt,
        "compare",
        async () => false
    );

    const { req, res, next } = creerContexte();

    await login(req, res, next);

    assert.equal(
        comparaisonUtilisateur.mock.callCount(),
        1
    );

    assert.equal(
        comparaisonUtilisateur.mock.calls[0].arguments[0],
        identifiants.password
    );

    assert.equal(
        comparaisonFictive.mock.callCount(),
        0
    );

    assert.equal(res.statusCode, 401);
    assert.equal(next.mock.callCount(), 0);
});

// TEST 7
test("Des identifiants invalides ne declenchent aucune comparaison fictive", async () => {

    const recherche = simulerMongoDB(null);

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => false
    );

    const { req, res, next } = creerContexte({

        email: "adresse-invalide",
        password: identifiants.password
    });

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 400);

    assert.equal(
        recherche.mock.callCount(),
        0
    );

    assert.equal(
        comparaison.mock.callCount(),
        0
    );

    assert.equal(next.mock.callCount(), 0);
});

// TEST 8
test("Une erreur bcrypt est transmise au gestionnaire Express", async () => {

    simulerMongoDB(null);

    const erreur = new Error(
        "Erreur bcrypt simulee"
    );

    const comparaison = mock.method(
        bcrypt,
        "compare",
        async () => {

            throw erreur;
        }
    );

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(comparaison.mock.callCount(), 1);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
    assert.equal(res.body, null);
    assert.equal(res.cookies.length, 0);
});