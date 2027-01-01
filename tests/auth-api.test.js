"use strict";

const {
    test,
    beforeEach,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const User = require("../models/user");
const { loginApi } = require("../controllers/auth");
const { verifyToken } = require("../services/jwt");

// Données fictives
const userId = "507f1f77bcf86cd799439011";

const identifiants = {
    email: "capitainerie@example.com",
    password: "MotDePasseTest123!"
};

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

// Création d'un utilisateur fictif
function creerUtilisateur(passwordValid = true) {

    return {
        _id: userId,
        name: "Capitainerie Russell",
        email: identifiants.email,
        password: "hash-fictif",
        tokenVersion: 0,

        async comparePassword(password) {

            return passwordValid &&
                password === identifiants.password;
        }
    };
}

// Simulation de MongoDB
function simulerMongoDB(utilisateur, erreur = null) {

    return mock.method(User, "findOne", () => ({

        async select() {

            if (erreur) {
                throw erreur;
            }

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
test("Une connexion API valide retourne HTTP 200", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.equal(
        res.body.message,
        "Connexion réussie"
    );

    assert.equal(next.mock.callCount(), 0);
});

// TEST 2
test("Le JWT retourne par loginApi est valide", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(
        typeof res.body.access_token,
        "string"
    );

    const payload = verifyToken(
        res.body.access_token
    );

    assert.equal(payload.sub, userId);
});

// TEST 3
test("Le type du jeton retourne est Bearer", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(
        res.body.token_type,
        "Bearer"
    );
});

// TEST 4
test("La duree de validite du JWT est correcte", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    const payload = verifyToken(
        res.body.access_token
    );

    assert.equal(payload.exp - payload.iat, 3600);

    assert.ok(
        Number.isInteger(res.body.expires_in)
    );

    assert.ok(res.body.expires_in > 0);
    assert.ok(res.body.expires_in <= 3600);

    const dureeRestante =
        payload.exp - Math.floor(Date.now() / 1000);

    assert.ok(
        Math.abs(
            res.body.expires_in - dureeRestante
        ) <= 1
    );
});

// TEST 5
test("La connexion API ne cree aucun cookie", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.cookies.length, 0);
});

// TEST 6
test("La reponse API ne contient aucune donnee confidentielle du compte", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.deepEqual(res.body.user, {
        id: userId,
        name: "Capitainerie Russell",
        email: identifiants.email
    });

    assert.equal(res.body.password, undefined);
    assert.equal(res.body.user.password, undefined);

    const contenu = JSON.stringify(res.body);

    assert.equal(
        contenu.includes("hash-fictif"),
        false
    );

    assert.equal(
        contenu.includes(identifiants.password),
        false
    );

    assert.equal(
        contenu.includes(process.env.JWT_SECRET),
        false
    );
});

// TEST 7
test("La mise en cache du JWT est interdite", async () => {

    simulerMongoDB(creerUtilisateur());

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(
        res.headers["cache-control"],
        "no-store"
    );

    assert.equal(
        res.headers["pragma"],
        "no-cache"
    );
});

// TEST 8
test("Une adresse e-mail absente est refusee", async () => {

    const recherche = simulerMongoDB(
        creerUtilisateur()
    );

    const { req, res, next } = creerContexte({
        password: identifiants.password
    });

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(recherche.mock.callCount(), 0);
    assert.equal(res.body.access_token, undefined);
});

// TEST 9
test("Un mot de passe absent est refuse", async () => {

    const recherche = simulerMongoDB(
        creerUtilisateur()
    );

    const { req, res, next } = creerContexte({
        email: identifiants.email
    });

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(recherche.mock.callCount(), 0);
    assert.equal(res.body.access_token, undefined);
});

// TEST 10
test("Une adresse e-mail invalide est refusee", async () => {

    const recherche = simulerMongoDB(
        creerUtilisateur()
    );

    const { req, res, next } = creerContexte({
        email: "adresse-invalide",
        password: identifiants.password
    });

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(recherche.mock.callCount(), 0);
    assert.equal(res.body.access_token, undefined);
});

// TEST 11
test("Un utilisateur inconnu ne recoit aucun JWT", async () => {

    simulerMongoDB(null);

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(res.body.access_token, undefined);
    assert.equal(res.cookies.length, 0);
});

// TEST 12
test("Un mot de passe incorrect ne permet pas la connexion API", async () => {

    simulerMongoDB(creerUtilisateur(false));

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Identifiants incorrects"
    });

    assert.equal(res.body.access_token, undefined);
    assert.equal(res.cookies.length, 0);
});

// TEST 13
test("L'adresse e-mail est normalisee avant la recherche", async () => {

    const recherche = simulerMongoDB(
        creerUtilisateur()
    );

    const { req, res, next } = creerContexte({
        email: "  CAPITAINERIE@EXAMPLE.COM  ",
        password: identifiants.password
    });

    await loginApi(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(recherche.mock.callCount(), 1);

    assert.deepEqual(
        recherche.mock.calls[0].arguments,
        [{
            email: "capitainerie@example.com"
        }]
    );
});

// TEST 14
test("Une erreur MongoDB est transmise au gestionnaire Express", async () => {

    const erreur = new Error(
        "MongoDB indisponible"
    );

    simulerMongoDB(null, erreur);

    const { req, res, next } = creerContexte();

    await loginApi(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
    assert.equal(res.body, null);
    assert.equal(res.cookies.length, 0);
});