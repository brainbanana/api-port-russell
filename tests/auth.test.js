"use strict";

const {
    test,
    beforeEach,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

const User = require("../models/user");
const authenticate = require("../middlewares/auth");
const { generateToken } = require("../services/jwt");

// Identifiant utilisateur fictif
const userId = "507f1f77bcf86cd799439011";

// Sauvegarde des variables d'environnement
let originalEnv;

beforeEach(() => {

    originalEnv = {
        JWT_SECRET: process.env.JWT_SECRET,
        JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN
    };

    process.env.JWT_SECRET =
        crypto.randomBytes(64).toString("hex");

    process.env.JWT_EXPIRES_IN = "1h";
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

// Simulation de MongoDB
function simulerUtilisateur(
    utilisateur = {
        _id: userId,
        tokenVersion: 0
    },
    erreur = null
) {

    return mock.method(User, "findById", () => ({

        select() {

            return {

                async lean() {

                    if (erreur) {
                        throw erreur;
                    }

                    return utilisateur;
                }
            };
        }
    }));
}

// Simulation des objets Express
function creerContexte(cookies) {

    const req = {
        cookies
    };

    const res = {

        statusCode: null,
        body: null,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        }
    };

    const next = mock.fn();

    return { req, res, next };
}

// TEST 1
test("Un JWT valide et un utilisateur existant sont acceptes", async () => {

    simulerUtilisateur();

    const { req, res, next } = creerContexte({
        token: generateToken(userId, 0)
    });

    await authenticate(req, res, next);

    assert.equal(next.mock.callCount(), 1);
    assert.deepEqual(next.mock.calls[0].arguments, []);
    assert.deepEqual(req.user, { id: userId });
    assert.equal(res.statusCode, null);
});

// TEST 2
test("Une requete sans cookies est refusee", async () => {

    const { req, res, next } = creerContexte(undefined);

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
    assert.equal(next.mock.callCount(), 0);
});

// TEST 3
test("Une requete sans JWT est refusee", async () => {

    const { req, res, next } = creerContexte({});

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
    assert.equal(next.mock.callCount(), 0);
});

// TEST 4
test("Un JWT vide est refuse", async () => {

    const { req, res, next } = creerContexte({
        token: ""
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
});

// TEST 5
test("Un JWT mal forme est refuse", async () => {

    const { req, res, next } = creerContexte({
        token: "jeton-invalide"
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.equal(
        res.body.error,
        "Jeton d'authentification invalide"
    );
});

// TEST 6
test("Un JWT expire est refuse", async () => {

    const token = jwt.sign(
        { sub: userId },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: -10
        }
    );

    const { req, res, next } = creerContexte({
        token
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.equal(
        res.body.error,
        "Session expirée, veuillez vous reconnecter"
    );
});

// TEST 7
test("Un JWT signe avec une autre cle est refuse", async () => {

    const autreSecret =
        crypto.randomBytes(64).toString("hex");

    const token = jwt.sign(
        { sub: userId },
        autreSecret,
        {
            algorithm: "HS256",
            expiresIn: "1h"
        }
    );

    const { req, res, next } = creerContexte({
        token
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
});

// TEST 8
test("Un JWT pas encore actif est refuse", async () => {

    const token = jwt.sign(
        { sub: userId },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            notBefore: "10m",
            expiresIn: "1h"
        }
    );

    const { req, res, next } = creerContexte({
        token
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
});

// TEST 9
test("Un JWT sans identifiant utilisateur est refuse", async () => {

    const token = jwt.sign(
        {},
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "1h"
        }
    );

    const { req, res, next } = creerContexte({
        token
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
});

// TEST 10
test("Un JWT sans expiration est refuse", async () => {

    const token = jwt.sign(
        { sub: userId },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256"
        }
    );

    const { req, res, next } = creerContexte({
        token
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
});

// TEST 11
test("Une cle JWT absente provoque une erreur interne", async () => {

    const token = generateToken(userId, 0);

    delete process.env.JWT_SECRET;

    const { req, res, next } = creerContexte({
        token
    });

    await authenticate(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.ok(
        next.mock.calls[0].arguments[0] instanceof Error
    );

    assert.equal(res.statusCode, null);
});

// TEST 12
test("Les details techniques d'un JWT invalide ne sont pas exposes", async () => {

    const { req, res, next } = creerContexte({
        token: "jeton-invalide"
    });

    await authenticate(req, res, next);

    assert.deepEqual(res.body, {
        error: "Jeton d'authentification invalide"
    });
});

// TEST 13
test("Un utilisateur supprime ne peut plus acceder aux ressources", async () => {

    simulerUtilisateur(null);

    const { req, res, next } = creerContexte({
        token: generateToken(userId, 0)
    });

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Authentification requise"
    });

    assert.equal(next.mock.callCount(), 0);
    assert.equal(req.user, undefined);
});

// TEST 14
test("Une erreur MongoDB est transmise au gestionnaire Express", async () => {

    const erreur = new Error("MongoDB indisponible");

    simulerUtilisateur(null, erreur);

    const { req, res, next } = creerContexte({
        token: generateToken(userId, 0)
    });

    await authenticate(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
    assert.equal(req.user, undefined);
});

// TEST 15
test("MongoDB est interroge avec l'identifiant du JWT", async () => {

    const recherche = simulerUtilisateur();

    const { req, res, next } = creerContexte({
        token: generateToken(userId, 0)
    });

    await authenticate(req, res, next);

    assert.equal(recherche.mock.callCount(), 1);

    assert.deepEqual(
        recherche.mock.calls[0].arguments,
        [userId]
    );
});

// TEST 16
test("MongoDB n'est pas interroge en absence de JWT", async () => {

    const recherche = simulerUtilisateur();

    const { req, res, next } = creerContexte({});

    await authenticate(req, res, next);

    assert.equal(recherche.mock.callCount(), 0);
    assert.equal(res.statusCode, 401);
});

// TEST 17
test("MongoDB n'est pas interroge si le JWT est invalide", async () => {

    const recherche = simulerUtilisateur();

    const { req, res, next } = creerContexte({
        token: "jeton-invalide"
    });

    await authenticate(req, res, next);

    assert.equal(recherche.mock.callCount(), 0);
    assert.equal(res.statusCode, 401);
});

// TEST 18
test("Seul l'identifiant est transmis dans req.user", async () => {

    simulerUtilisateur({
        _id: userId,
        name: "Utilisateur fictif",
        email: "test@example.com",
        password: "hash-fictif",
        tokenVersion: 0
    });

    const { req, res, next } = creerContexte({
        token: generateToken(userId, 0)
    });

    await authenticate(req, res, next);

    assert.deepEqual(req.user, {
        id: userId
    });

    assert.equal(req.user.password, undefined);
    assert.equal(req.user.email, undefined);
    assert.equal(req.user.name, undefined);
    assert.equal(req.user.tokenVersion, undefined);
});

// TEST 19
test("Un JWT Bearer valide permet l'authentification", async () => {

    simulerUtilisateur();

    const { req, res, next } = creerContexte({});

    req.headers = {
        authorization: `Bearer ${generateToken(userId, 0)}`
    };

    await authenticate(req, res, next);

    assert.equal(next.mock.callCount(), 1);
    assert.deepEqual(next.mock.calls[0].arguments, []);
    assert.deepEqual(req.user, { id: userId });
    assert.equal(req.authSource, "bearer");
    assert.equal(res.statusCode, null);
});

// TEST 20
test("Le mode cookie est correctement identifie", async () => {

    simulerUtilisateur();

    const { req, res, next } = creerContexte({
        token: generateToken(userId, 0)
    });

    await authenticate(req, res, next);

    assert.equal(req.authSource, "cookie");
    assert.equal(next.mock.callCount(), 1);
    assert.deepEqual(next.mock.calls[0].arguments, []);
});

// TEST 21
test("Un Bearer invalide est refuse", async () => {

    const recherche = simulerUtilisateur();

    const { req, res, next } = creerContexte({});

    req.headers = {
        authorization: "Bearer jeton-invalide"
    };

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
    assert.equal(next.mock.callCount(), 0);
    assert.equal(recherche.mock.callCount(), 0);
    assert.equal(req.authSource, undefined);
});

// TEST 22
test("Un Bearer expire est refuse", async () => {

    const token = jwt.sign(
        { sub: userId },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: -10
        }
    );

    const { req, res, next } = creerContexte({});

    req.headers = {
        authorization: `Bearer ${token}`
    };

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.equal(
        res.body.error,
        "Session expirée, veuillez vous reconnecter"
    );

    assert.equal(next.mock.callCount(), 0);
});

// TEST 23
test("Un Bearer valide avec un compte supprime est refuse", async () => {

    simulerUtilisateur(null);

    const { req, res, next } = creerContexte({});

    req.headers = {
        authorization: `Bearer ${generateToken(userId, 0)}`
    };

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);
    assert.equal(next.mock.callCount(), 0);
    assert.equal(req.user, undefined);
    assert.equal(req.authSource, undefined);
});

// TEST 24
test("Un cookie et un Bearer simultanes sont refuses", async () => {

    const recherche = simulerUtilisateur();

    const token = generateToken(userId, 0);

    const { req, res, next } = creerContexte({
        token
    });

    req.headers = {
        authorization: `Bearer ${token}`
    };

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Plusieurs modes d'authentification détectés"
    });

    assert.equal(next.mock.callCount(), 0);
    assert.equal(recherche.mock.callCount(), 0);
});

// TEST 25
test("Un en-tete Authorization mal forme est refuse", async () => {

    const recherche = simulerUtilisateur();

    const { req, res, next } = creerContexte({});

    req.headers = {
        authorization: "Basic identifiants"
    };

    await authenticate(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "En-tête Authorization invalide"
    });

    assert.equal(next.mock.callCount(), 0);
    assert.equal(recherche.mock.callCount(), 0);
});

// TEST 26
test("Une erreur MongoDB avec Bearer est transmise a Express", async () => {

    const erreur = new Error("MongoDB indisponible");

    simulerUtilisateur(null, erreur);

    const { req, res, next } = creerContexte({});

    req.headers = {
        authorization: `Bearer ${generateToken(userId, 0)}`
    };

    await authenticate(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(req.user, undefined);
    assert.equal(req.authSource, undefined);
    assert.equal(res.statusCode, null);
});