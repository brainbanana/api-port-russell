"use strict";

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

const {
    generateToken,
    verifyToken
} = require("../services/jwt");

// Données réservées aux tests
const userId = "507f1f77bcf86cd799439011";
const testSecret = crypto.randomBytes(64).toString("hex");

// Sauvegarde des variables d'environnement
let originalSecret;
let originalExpiresIn;

beforeEach(() => {
    originalSecret = process.env.JWT_SECRET;
    originalExpiresIn = process.env.JWT_EXPIRES_IN;

    process.env.JWT_SECRET = testSecret;
    process.env.JWT_EXPIRES_IN = "1h";
});

afterEach(() => {
    if (originalSecret === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = originalSecret;
    }

    if (originalExpiresIn === undefined) {
        delete process.env.JWT_EXPIRES_IN;
    } else {
        process.env.JWT_EXPIRES_IN = originalExpiresIn;
    }
});

// Test 1
test("Un jeton JWT valide est genere", () => {
    const token = generateToken(userId, 0);

    assert.equal(typeof token, "string");
    assert.equal(token.split(".").length, 3);
});

// Test 2
test("Un jeton valide est correctement verifie", () => {
    const token = generateToken(userId, 0);
    const payload = verifyToken(token);

    assert.equal(payload.sub, userId);
});

// Test 3
test("Le jeton possede une duree de validite de 1 heure", () => {
    const token = generateToken(userId, 0);
    const payload = verifyToken(token);

    assert.equal(payload.exp - payload.iat, 3600);
});

// Test 4
test("Le jeton utilise uniquement l'algorithme HS256", () => {
    const token = generateToken(userId, 0);
    const decoded = jwt.decode(token, { complete: true });

    assert.equal(decoded.header.alg, "HS256");
});

// Test 5
test("Le jeton ne contient aucune donnee confidentielle", () => {
    const token = generateToken(userId, 0);
    const payload = verifyToken(token);

    assert.deepEqual(
        Object.keys(payload).sort(),
        ["exp", "iat", "sub", "tokenVersion"]
    );
});

// Test 6
test("Un identifiant utilisateur invalide est refuse", () => {
    assert.throws(
        () => generateToken("identifiant-invalide",0),
        /identifiant utilisateur est invalide/
    );
});

// Test 7
test("Un identifiant utilisateur absent est refuse", () => {
    assert.throws(
        () => generateToken(),
        /identifiant utilisateur est invalide/
    );
});

// Test 8
test("Une cle secrete absente est refusee", () => {
    delete process.env.JWT_SECRET;

    assert.throws(
        () => generateToken(userId, 0),
        /absente ou invalide/
    );
});

// Test 9
test("Une cle secrete invalide est refusee", () => {
    process.env.JWT_SECRET = "cle-trop-courte";

    assert.throws(
        () => generateToken(userId, 0),
        /absente ou invalide/
    );
});

// Test 10
test("Un jeton absent est refuse", () => {
    assert.throws(
        () => verifyToken(),
        /jeton est absent ou invalide/
    );
});

// Test 11
test("Un jeton vide est refuse", () => {
    assert.throws(
        () => verifyToken(""),
        /jeton est absent ou invalide/
    );
});

// Test 12
test("Un jeton mal forme est refuse", () => {
    assert.throws(
        () => verifyToken("jeton-invalide"),
        { name: "JsonWebTokenError" }
    );
});

// Test 13
test("Un jeton expire est refuse", () => {
    const token = jwt.sign(
        { sub: userId },
        testSecret,
        {
            algorithm: "HS256",
            expiresIn: -1
        }
    );

    assert.throws(
        () => verifyToken(token),
        { name: "TokenExpiredError" }
    );
});

// Test 14
test("Un jeton signe avec une autre cle est refuse", () => {
    const otherSecret = crypto.randomBytes(64).toString("hex");

    const token = jwt.sign(
        { sub: userId },
        otherSecret,
        {
            algorithm: "HS256",
            expiresIn: "1h"
        }
    );

    assert.throws(
        () => verifyToken(token),
        /invalid signature/
    );
});

// Test 15
test("Un jeton falsifie est refuse", () => {
    const token = generateToken(userId, 0);

    const [header, payload, signature] = token.split(".");

    const modifiedPayload = Buffer.from(
        JSON.stringify({
            ...JSON.parse(
                Buffer.from(payload, "base64url").toString()
            ),
            sub: "507f1f77bcf86cd799439012"
        })
    ).toString("base64url");

    const modifiedToken =
        `${header}.${modifiedPayload}.${signature}`;

    assert.throws(
        () => verifyToken(modifiedToken),
        /invalid signature/
    );
});

// Test 16
test("Un algorithme non autorise est refuse", () => {
    const token = jwt.sign(
        { sub: userId },
        testSecret,
        {
            algorithm: "HS384",
            expiresIn: "1h"
        }
    );

    assert.throws(
        () => verifyToken(token),
        /invalid algorithm/
    );
});

// Test 17
test("Un jeton sans identifiant utilisateur est refuse", () => {
    const token = jwt.sign(
        {},
        testSecret,
        {
            algorithm: "HS256",
            expiresIn: "1h"
        }
    );

    assert.throws(
        () => verifyToken(token),
        /contenu du jeton est invalide/
    );
});

// Test 18
test("Un jeton sans date d'expiration est refuse", () => {
    const token = jwt.sign(
        { sub: userId },
        testSecret,
        { algorithm: "HS256" }
    );

    assert.throws(
        () => verifyToken(token),
        /contenu du jeton est invalide/
    );
});