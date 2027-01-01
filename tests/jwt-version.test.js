"use strict";

const {
    test,
    beforeEach,
    afterEach
} = require("node:test");

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

const {
    generateToken,
    verifyToken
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

    for (const [key, value] of Object.entries(originalEnv)) {

        if (value === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = value;
        }
    }
});

// Generation manuelle d'un JWT pour les tests
function creerJetonManuel(payload) {

    return jwt.sign(

        {
            sub: USER_ID,
            ...payload
        },

        process.env.JWT_SECRET,

        {
            algorithm: "HS256",
            expiresIn: "1h"
        }
    );
}


// ==========================================
// GENERATION DES JWT
// ==========================================

// Test 1
test("generateToken accepte la version 0", () => {

    const token = generateToken(USER_ID, 0);
    const payload = verifyToken(token);

    assert.equal(payload.tokenVersion, 0);
});

// Test 2
test("generateToken accepte la version 1", () => {

    const token = generateToken(USER_ID, 1);
    const payload = verifyToken(token);

    assert.equal(payload.tokenVersion, 1);
});

// Test 3
test("generateToken accepte la version 25", () => {

    const token = generateToken(USER_ID, 25);
    const payload = verifyToken(token);

    assert.equal(payload.tokenVersion, 25);
});

// Test 4
test("generateToken refuse une version negative", () => {

    assert.throws(
        () => generateToken(USER_ID, -1),
        /La version du jeton est invalide/
    );
});

// Test 5
test("generateToken refuse une version decimale", () => {

    assert.throws(
        () => generateToken(USER_ID, 1.5),
        /La version du jeton est invalide/
    );
});

// Test 6
test("generateToken refuse une version sous forme de chaine", () => {

    assert.throws(
        () => generateToken(USER_ID, "1"),
        /La version du jeton est invalide/
    );
});

// Test 7
test("generateToken refuse une version null", () => {

    assert.throws(
        () => generateToken(USER_ID, null),
        /La version du jeton est invalide/
    );
});

// Test 8
test("generateToken refuse une version NaN", () => {

    assert.throws(
        () => generateToken(USER_ID, NaN),
        /La version du jeton est invalide/
    );
});

// Test 9
test("generateToken refuse une version Infinity", () => {

    assert.throws(
        () => generateToken(USER_ID, Infinity),
        /La version du jeton est invalide/
    );
});

// Test 10
test("generateToken refuse un entier non sur", () => {

    assert.throws(

        () => generateToken(
            USER_ID,
            Number.MAX_SAFE_INTEGER + 1
        ),

        /La version du jeton est invalide/
    );
});


// ==========================================
// VERIFICATION DES JWT
// ==========================================

// Test 11
test("verifyToken accepte un JWT signe avec une version valide", () => {

    const token = creerJetonManuel({
        tokenVersion: 3
    });

    const payload = verifyToken(token);

    assert.equal(payload.sub, USER_ID);
    assert.equal(payload.tokenVersion, 3);
});

// Test 12
test("verifyToken refuse un ancien JWT sans version", () => {

    const token = creerJetonManuel({});

    assert.throws(
        () => verifyToken(token),
        /Le contenu du jeton est invalide/
    );
});

// Test 13
test("verifyToken refuse un JWT avec une version negative", () => {

    const token = creerJetonManuel({
        tokenVersion: -1
    });

    assert.throws(
        () => verifyToken(token),
        /Le contenu du jeton est invalide/
    );
});

// Test 14
test("verifyToken refuse un JWT avec une version decimale", () => {

    const token = creerJetonManuel({
        tokenVersion: 1.5
    });

    assert.throws(
        () => verifyToken(token),
        /Le contenu du jeton est invalide/
    );
});

// Test 15
test("verifyToken refuse un JWT avec une version de type chaine", () => {

    const token = creerJetonManuel({
        tokenVersion: "1"
    });

    assert.throws(
        () => verifyToken(token),
        /Le contenu du jeton est invalide/
    );
});

// Test 16
test("verifyToken refuse un JWT avec une version null", () => {

    const token = creerJetonManuel({
        tokenVersion: null
    });

    assert.throws(
        () => verifyToken(token),
        /Le contenu du jeton est invalide/
    );
});

// Test 17
test("verifyToken refuse un JWT avec un entier non sur", () => {

    const token = creerJetonManuel({
        tokenVersion: Number.MAX_SAFE_INTEGER + 1
    });

    assert.throws(
        () => verifyToken(token),
        /Le contenu du jeton est invalide/
    );
});


// ==========================================
// INTEGRITE DE LA SIGNATURE
// ==========================================

// Test 18
test("verifyToken refuse une modification frauduleuse de la version", () => {

    const token = generateToken(USER_ID, 0);

    const [header, payload, signature] = token.split(".");

    // Lecture du contenu du JWT
    const decodedPayload = JSON.parse(

        Buffer.from(
            payload,
            "base64url"
        ).toString("utf8")
    );

    // Modification volontaire de la version
    decodedPayload.tokenVersion = 1;

    const modifiedPayload = Buffer.from(

        JSON.stringify(decodedPayload),

        "utf8"

    ).toString("base64url");

    // Reconstruction sans nouvelle signature
    const modifiedToken = [
        header,
        modifiedPayload,
        signature
    ].join(".");

    // Le jeton modifie doit etre refuse
    assert.throws(
        () => verifyToken(modifiedToken),
        /invalid signature/
    );
});

// ==========================================
// VERSION OBLIGATOIRE
// ==========================================

// Test 19
test("La generation du JWT refuse une version absente", () => {

    assert.throws(

        () => generateToken(USER_ID),

        /La version du jeton est invalide/
    );
});

// Test 20
test("La generation du JWT refuse une version undefined", () => {

    assert.throws(

        () => generateToken(USER_ID, undefined),

        /La version du jeton est invalide/
    );
});

// Test 21
test("La generation du JWT refuse une version booleenne", () => {

    assert.throws(

        () => generateToken(USER_ID, false),

        /La version du jeton est invalide/
    );
});

// Test 22
test("La generation du JWT refuse une version vide", () => {

    assert.throws(

        () => generateToken(USER_ID, ""),

        /La version du jeton est invalide/
    );
});