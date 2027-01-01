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

const {
    login,
    loginApi
} = require("../controllers/auth");

const {
    verifyToken
} = require("../services/jwt");


// ==========================================
// DONNEES FICTIVES
// ==========================================

const USER_ID = "507f1f77bcf86cd799439011";
const USER_NAME = "Utilisateur fictif";
const USER_EMAIL = "test@example.com";
const USER_PASSWORD = "MotDePasseFictif123!";

let originalEnv;


// ==========================================
// CONFIGURATION DES TESTS
// ==========================================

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


// ==========================================
// FONCTIONS DE SIMULATION
// ==========================================

// Simulation d'un utilisateur MongoDB
function simulerUtilisateur(tokenVersion) {

    const utilisateur = {

        _id: USER_ID,
        name: USER_NAME,
        email: USER_EMAIL,
        password: "hash-bcrypt-fictif",
        tokenVersion,

        comparePassword: mock.fn(async (password) => {
            return password === USER_PASSWORD;
        })
    };

    const query = {

        select: mock.fn(async function () {
            return utilisateur;
        })
    };

    mock.method(User, "findOne", () => query);

    return { utilisateur, query };
}

// Simulation des objets Express
function creerContexte() {

    const req = {

        body: {
            email: USER_EMAIL,
            password: USER_PASSWORD
        }
    };

    const res = {

        statusCode: null,
        body: null,
        headers: {},
        cookies: {},

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        },

        set(name, value) {

            this.headers[name] = value;

            return this;
        },

        cookie(name, value, options) {

            this.cookies[name] = {
                value,
                options
            };

            return this;
        }
    };

    const next = mock.fn();

    return { req, res, next };
}


// ==========================================
// VERIFICATION DES CONNEXIONS
// ==========================================

// Verification d'une connexion Web
function verifierConnexionWeb(contexte, version) {

    const { res, next } = contexte;

    assert.equal(res.statusCode, 200);
    assert.equal(next.mock.callCount(), 0);

    assert.ok(res.cookies.token);

    const payload = verifyToken(
        res.cookies.token.value
    );

    assert.equal(payload.sub, USER_ID);
    assert.equal(payload.tokenVersion, version);

    assert.equal(
        res.cookies.token.options.httpOnly,
        true
    );

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
}

// Verification d'une connexion API
function verifierConnexionApi(contexte, version) {

    const { res, next } = contexte;

    assert.equal(res.statusCode, 200);
    assert.equal(next.mock.callCount(), 0);

    assert.ok(res.body.access_token);

    const payload = verifyToken(
        res.body.access_token
    );

    assert.equal(payload.sub, USER_ID);
    assert.equal(payload.tokenVersion, version);

    assert.equal(res.body.token_type, "Bearer");

    assert.equal(
        Object.keys(res.cookies).length,
        0
    );

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
}


// ==========================================
// CONNEXION WEB
// ==========================================

// Tests 1 a 3
for (const version of [0, 1, 5]) {

    test(
        `La connexion Web transmet la version ${version}`,
        async () => {

            simulerUtilisateur(version);

            const contexte = creerContexte();

            await login(
                contexte.req,
                contexte.res,
                contexte.next
            );

            verifierConnexionWeb(
                contexte,
                version
            );
        }
    );
}


// ==========================================
// CONNEXION API
// ==========================================

// Tests 4 a 6
for (const version of [0, 1, 5]) {

    test(
        `La connexion API transmet la version ${version}`,
        async () => {

            simulerUtilisateur(version);

            const contexte = creerContexte();

            await loginApi(
                contexte.req,
                contexte.res,
                contexte.next
            );

            verifierConnexionApi(
                contexte,
                version
            );
        }
    );
}


// ==========================================
// SELECTION DES CHAMPS MONGODB
// ==========================================

// Test 7
test("La connexion Web selectionne les champs necessaires", async () => {

    const { query } = simulerUtilisateur(3);

    const contexte = creerContexte();

    await login(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierConnexionWeb(contexte, 3);

    assert.equal(User.findOne.mock.callCount(), 1);

    assert.deepEqual(
        User.findOne.mock.calls[0].arguments,
        [{ email: USER_EMAIL }]
    );

    assert.equal(query.select.mock.callCount(), 1);

    assert.deepEqual(
        query.select.mock.calls[0].arguments,
        ["+password +tokenVersion"]
    );
});

// Test 8
test("La connexion API selectionne les champs necessaires", async () => {

    const { query } = simulerUtilisateur(3);

    const contexte = creerContexte();

    await loginApi(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierConnexionApi(contexte, 3);

    assert.equal(User.findOne.mock.callCount(), 1);

    assert.deepEqual(
        User.findOne.mock.calls[0].arguments,
        [{ email: USER_EMAIL }]
    );

    assert.equal(query.select.mock.callCount(), 1);

    assert.deepEqual(
        query.select.mock.calls[0].arguments,
        ["+password +tokenVersion"]
    );
});


// ==========================================
// CONFIDENTIALITE DES REPONSES
// ==========================================

// Test 9
test("La connexion Web ne transmet pas les donnees internes", async () => {

    simulerUtilisateur(4);

    const contexte = creerContexte();

    await login(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierConnexionWeb(contexte, 4);

    assert.deepEqual(contexte.res.body.user, {
        id: USER_ID,
        name: USER_NAME,
        email: USER_EMAIL
    });

    assert.equal(
        contexte.res.body.user.password,
        undefined
    );

    assert.equal(
        contexte.res.body.user.tokenVersion,
        undefined
    );

    assert.equal(
        contexte.res.body.access_token,
        undefined
    );
});

// Test 10
test("La connexion API ne transmet pas les donnees internes", async () => {

    simulerUtilisateur(4);

    const contexte = creerContexte();

    await loginApi(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierConnexionApi(contexte, 4);

    assert.deepEqual(contexte.res.body.user, {
        id: USER_ID,
        name: USER_NAME,
        email: USER_EMAIL
    });

    assert.equal(
        contexte.res.body.user.password,
        undefined
    );

    assert.equal(
        contexte.res.body.user.tokenVersion,
        undefined
    );
});


// ==========================================
// VERSIONS INVALIDES
// ==========================================

// Test 11
test("La connexion Web refuse une version invalide", async () => {

    simulerUtilisateur(-1);

    const contexte = creerContexte();

    await login(
        contexte.req,
        contexte.res,
        contexte.next
    );

    assert.equal(contexte.next.mock.callCount(), 1);

    const erreur =
        contexte.next.mock.calls[0].arguments[0];

    assert.ok(erreur instanceof Error);

    assert.match(
        erreur.message,
        /La version du jeton est invalide/
    );

    assert.equal(contexte.res.statusCode, null);

    assert.equal(
        Object.keys(contexte.res.cookies).length,
        0
    );
});

// Test 12
test("La connexion API refuse une version invalide", async () => {

    simulerUtilisateur(-1);

    const contexte = creerContexte();

    await loginApi(
        contexte.req,
        contexte.res,
        contexte.next
    );

    assert.equal(contexte.next.mock.callCount(), 1);

    const erreur =
        contexte.next.mock.calls[0].arguments[0];

    assert.ok(erreur instanceof Error);

    assert.match(
        erreur.message,
        /La version du jeton est invalide/
    );

    assert.equal(contexte.res.statusCode, null);
    assert.equal(contexte.res.body, null);

    assert.equal(
        Object.keys(contexte.res.cookies).length,
        0
    );
});