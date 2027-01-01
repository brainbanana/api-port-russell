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
const authenticate = require("../middlewares/auth");

const {
    generateToken
} = require("../services/jwt");

// Identifiant utilisateur fictif
const USER_ID = "507f1f77bcf86cd799439011";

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


// ==========================================
// FONCTIONS DE SIMULATION
// ==========================================

// Simulation de MongoDB
function simulerUtilisateur(utilisateur) {

    const query = {

        select: mock.fn(function () {
            return this;
        }),

        lean: mock.fn(async function () {
            return utilisateur;
        })
    };

    mock.method(User, "findById", () => query);

    return query;
}

// Simulation des objets Express
function creerContexte(token, source = "cookie") {

    const req = {

        cookies: source === "cookie"
            ? { token }
            : {},

        headers: source === "bearer"
            ? { authorization: `Bearer ${token}` }
            : {}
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

// Verification d'un acces autorise
function verifierAcceptation(contexte, source) {

    const { req, res, next } = contexte;

    assert.equal(next.mock.callCount(), 1);

    assert.deepEqual(
        next.mock.calls[0].arguments,
        []
    );

    assert.equal(res.statusCode, null);

    assert.deepEqual(req.user, {
        id: USER_ID
    });

    assert.equal(req.authSource, source);
}

// Verification d'un acces refuse
function verifierRefus(contexte) {

    const { req, res, next } = contexte;

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Session invalide. Veuillez vous reconnecter."
    });

    assert.equal(next.mock.callCount(), 0);
    assert.equal(req.user, undefined);
    assert.equal(req.authSource, undefined);
}


// ==========================================
// AUTHENTIFICATION PAR COOKIE
// ==========================================

// Test 1
test("Un cookie avec une version 0 identique est accepte", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 0
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 0)
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierAcceptation(contexte, "cookie");
});

// Test 2
test("Un cookie avec une version 5 identique est accepte", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 5
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 5)
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierAcceptation(contexte, "cookie");
});

// Test 3
test("Un ancien JWT transmis par cookie est refuse", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 1
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 0)
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierRefus(contexte);
});

// Test 4
test("Un JWT avec une version superieure est refuse", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 1
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 2)
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierRefus(contexte);
});


// ==========================================
// AUTHENTIFICATION PAR BEARER
// ==========================================

// Test 5
test("Un Bearer avec une version identique est accepte", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 3
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 3),
        "bearer"
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierAcceptation(contexte, "bearer");
});

// Test 6
test("Un ancien JWT transmis par Bearer est refuse", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 3
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 2),
        "bearer"
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierRefus(contexte);
});


// ==========================================
// VERSIONS INVALIDES DANS MONGODB
// ==========================================

// Tests 7 a 12
const versionsInvalides = [

    {
        nom: "absente",
        utilisateur: {
            _id: USER_ID
        }
    },

    {
        nom: "null",
        utilisateur: {
            _id: USER_ID,
            tokenVersion: null
        }
    },

    {
        nom: "negative",
        utilisateur: {
            _id: USER_ID,
            tokenVersion: -1
        }
    },

    {
        nom: "decimale",
        utilisateur: {
            _id: USER_ID,
            tokenVersion: 1.5
        }
    },

    {
        nom: "de type chaine",
        utilisateur: {
            _id: USER_ID,
            tokenVersion: "0"
        }
    },

    {
        nom: "numerique non sure",
        utilisateur: {
            _id: USER_ID,
            tokenVersion: Number.MAX_SAFE_INTEGER + 1
        }
    }
];

for (const cas of versionsInvalides) {

    test(
        `Une version MongoDB ${cas.nom} est refusee`,
        async () => {

            simulerUtilisateur(cas.utilisateur);

            const contexte = creerContexte(
                generateToken(USER_ID, 0)
            );

            await authenticate(
                contexte.req,
                contexte.res,
                contexte.next
            );

            verifierRefus(contexte);
        }
    );
}


// ==========================================
// REVOCATION DES JWT
// ==========================================

// Test 13
test("Un JWT est revoque apres un changement de version", async () => {

    const utilisateur = {
        _id: USER_ID,
        tokenVersion: 0
    };

    simulerUtilisateur(utilisateur);

    const ancienToken = generateToken(USER_ID, 0);

    // Premiere requete avant le changement
    const avant = creerContexte(ancienToken);

    await authenticate(
        avant.req,
        avant.res,
        avant.next
    );

    verifierAcceptation(avant, "cookie");

    // Simulation du changement de version
    utilisateur.tokenVersion = 1;

    // Deuxieme requete avec le meme JWT
    const apres = creerContexte(ancienToken);

    await authenticate(
        apres.req,
        apres.res,
        apres.next
    );

    verifierRefus(apres);
});

// Test 14
test("Un nouveau JWT est accepte apres la revocation", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 1
    });

    const ancien = creerContexte(
        generateToken(USER_ID, 0)
    );

    await authenticate(
        ancien.req,
        ancien.res,
        ancien.next
    );

    verifierRefus(ancien);

    const nouveau = creerContexte(
        generateToken(USER_ID, 1)
    );

    await authenticate(
        nouveau.req,
        nouveau.res,
        nouveau.next
    );

    verifierAcceptation(nouveau, "cookie");
});


// ==========================================
// CONFIDENTIALITE ET SELECTION DES CHAMPS
// ==========================================

// Test 15
test("Le middleware ne transmet pas les donnees internes", async () => {

    simulerUtilisateur({
        _id: USER_ID,
        name: "Utilisateur fictif",
        email: "test@example.com",
        password: "hash-fictif",
        tokenVersion: 4
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 4)
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierAcceptation(contexte, "cookie");

    assert.equal(contexte.req.user.password, undefined);
    assert.equal(contexte.req.user.email, undefined);
    assert.equal(contexte.req.user.name, undefined);
    assert.equal(contexte.req.user.tokenVersion, undefined);
});

// Test 16
test("MongoDB est interroge avec les champs necessaires", async () => {

    const query = simulerUtilisateur({
        _id: USER_ID,
        tokenVersion: 0
    });

    const contexte = creerContexte(
        generateToken(USER_ID, 0)
    );

    await authenticate(
        contexte.req,
        contexte.res,
        contexte.next
    );

    verifierAcceptation(contexte, "cookie");

    assert.equal(User.findById.mock.callCount(), 1);

    assert.deepEqual(
        User.findById.mock.calls[0].arguments,
        [USER_ID]
    );

    assert.equal(query.select.mock.callCount(), 1);

    assert.deepEqual(
        query.select.mock.calls[0].arguments,
        ["_id +tokenVersion"]
    );

    assert.equal(query.lean.mock.callCount(), 1);
});