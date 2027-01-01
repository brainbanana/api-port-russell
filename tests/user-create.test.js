"use strict";

const { test, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const User = require("../models/user");
const { createUser } = require("../controllers/user");

// Donnees fictives valides
const VALID_USER = {
    name: "Nouvel utilisateur",
    email: "utilisateur@example.com",
    password: "MotDePasseFictif123!"
};

// Simulation du contexte Express
function creerContexte(body) {

    const req = {
        body
    };

    const res = {

        statusCode: null,
        body: null,
        headers: {},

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
        }
    };

    const next = mock.fn();

    return {
        req,
        res,
        next
    };
}

// Simulation des operations MongoDB
function simulerCreation({
    existingUser = null,
    existsError = null,
    saveError = null
} = {}) {

    const existsMock = mock.method(
        User,
        "exists",
        async function () {

            if (existsError) {
                throw existsError;
            }

            return existingUser;
        }
    );

    const saveMock = mock.method(
        User.prototype,
        "save",
        async function () {

            if (saveError) {
                throw saveError;
            }

            this.password = "hash-bcrypt-fictif";
            this.createdAt = new Date("2026-01-01");
            this.updatedAt = new Date("2026-01-01");

            return this;
        }
    );

    return {
        existsMock,
        saveMock
    };
}

// Verification commune des donnees invalides
async function verifierDonneesInvalides(body) {

    const { existsMock, saveMock } = simulerCreation();

    const { req, res, next } = creerContexte(body);

    await createUser(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(typeof res.body.error, "string");

    // Aucune operation MongoDB ne doit etre effectuee
    assert.equal(existsMock.mock.callCount(), 0);
    assert.equal(saveMock.mock.callCount(), 0);
    assert.equal(next.mock.callCount(), 0);
}

// Restauration des fonctions apres chaque test
afterEach(() => {
    mock.restoreAll();
});


// ==========================================
// CREATION ET CONFIDENTIALITE
// ==========================================

// Test 1
test("createUser cree un utilisateur valide", async () => {

    const { saveMock } = simulerCreation();

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.name, VALID_USER.name);
    assert.equal(res.body.email, VALID_USER.email);

    assert.equal(
        mongoose.isObjectIdOrHexString(res.body.id),
        true
    );

    assert.equal(saveMock.mock.callCount(), 1);
    assert.equal(next.mock.callCount(), 0);
});

// Test 2
test("createUser normalise le nom", async () => {

    simulerCreation();

    const { req, res, next } = creerContexte({
        ...VALID_USER,
        name: "  Nouvel utilisateur  "
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.name, "Nouvel utilisateur");
});

// Test 3
test("createUser normalise l'adresse email", async () => {

    const { existsMock } = simulerCreation();

    const { req, res, next } = creerContexte({
        ...VALID_USER,
        email: "  UTILISATEUR@EXAMPLE.COM  "
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 201);

    assert.equal(
        res.body.email,
        "utilisateur@example.com"
    );

    assert.deepEqual(
        existsMock.mock.calls[0].arguments,
        [{ email: "utilisateur@example.com" }]
    );
});

// Test 4
test("createUser ne retourne aucun mot de passe", async () => {

    simulerCreation();

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 201);
    assert.equal(Object.hasOwn(res.body, "password"), false);

    const response = JSON.stringify(res.body);

    assert.equal(response.includes(VALID_USER.password), false);
    assert.equal(response.includes("hash-bcrypt-fictif"), false);
});

// Test 5
test("createUser exclut les champs internes", async () => {

    simulerCreation();

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 201);

    assert.deepEqual(
        Object.keys(res.body).sort(),
        [
            "id",
            "name",
            "email",
            "createdAt",
            "updatedAt"
        ].sort()
    );
});

// Test 6
test("createUser interdit la mise en cache", async () => {

    simulerCreation();

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 201);

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
});


// ==========================================
// VALIDATION DES DONNEES
// ==========================================

// Test 7
test("createUser refuse un corps absent", async () => {

    await verifierDonneesInvalides(undefined);
});

// Test 8
test("createUser refuse un tableau", async () => {

    await verifierDonneesInvalides([VALID_USER]);
});

// Test 9
test("createUser refuse une chaine", async () => {

    await verifierDonneesInvalides("donnees-invalides");
});

// Test 10
test("createUser refuse le champ isAdmin", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        isAdmin: true
    });
});

// Test 11
test("createUser refuse un identifiant impose", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        _id: "507f1f77bcf86cd799439011"
    });
});

// Test 12
test("createUser refuse un nom absent", async () => {

    const body = { ...VALID_USER };

    delete body.name;

    await verifierDonneesInvalides(body);
});

// Test 13
test("createUser refuse un email absent", async () => {

    const body = { ...VALID_USER };

    delete body.email;

    await verifierDonneesInvalides(body);
});

// Test 14
test("createUser refuse un mot de passe absent", async () => {

    const body = { ...VALID_USER };

    delete body.password;

    await verifierDonneesInvalides(body);
});

// Test 15
test("createUser refuse un nom trop court", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        name: "A"
    });
});

// Test 16
test("createUser refuse un nom trop long", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        name: "A".repeat(101)
    });
});

// Test 17
test("createUser refuse un email invalide", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        email: "adresse-invalide"
    });
});

// Test 18
test("createUser refuse un mot de passe trop court", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        password: "Court123!"
    });
});

// Test 19
test("createUser refuse un mot de passe de plus de 72 octets", async () => {

    const password = "\u00e9".repeat(37);

    assert.equal(Buffer.byteLength(password, "utf8"), 74);

    await verifierDonneesInvalides({
        ...VALID_USER,
        password
    });
});

// Test 20
test("createUser refuse un mot de passe compose d'espaces", async () => {

    await verifierDonneesInvalides({
        ...VALID_USER,
        password: " ".repeat(12)
    });
});


// ==========================================
// DOUBLONS ET GESTION DES ERREURS
// ==========================================

// Test 21
test("createUser refuse une adresse email deja utilisee", async () => {

    const { saveMock } = simulerCreation({
        existingUser: {
            _id: new mongoose.Types.ObjectId()
        }
    });

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 409);

    assert.deepEqual(res.body, {
        error: "Cette adresse e-mail est déjà utilisée"
    });

    assert.equal(saveMock.mock.callCount(), 0);
    assert.equal(next.mock.callCount(), 0);
});

// Test 22
test("createUser intercepte une violation de l'index unique", async () => {

    const erreur = new Error("Duplicate key");

    erreur.code = 11000;

    const { saveMock } = simulerCreation({
        saveError: erreur
    });

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 409);

    assert.deepEqual(res.body, {
        error: "Cette adresse e-mail est déjà utilisée"
    });

    assert.equal(saveMock.mock.callCount(), 1);
    assert.equal(next.mock.callCount(), 0);
});

// Test 23
test("createUser intercepte les erreurs de validation Mongoose", async () => {

    const erreur = new mongoose.Error.ValidationError();

    simulerCreation({
        saveError: erreur
    });

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(res.statusCode, 400);

    assert.deepEqual(res.body, {
        error: "Données utilisateur invalides"
    });

    assert.equal(next.mock.callCount(), 0);
});

// Test 24
test("createUser transmet les erreurs MongoDB inattendues", async () => {

    const erreur = new Error("Erreur MongoDB simulee");

    const { saveMock } = simulerCreation({
        existsError: erreur
    });

    const { req, res, next } = creerContexte({
        ...VALID_USER
    });

    await createUser(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
    assert.equal(saveMock.mock.callCount(), 0);
});