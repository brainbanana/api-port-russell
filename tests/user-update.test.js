"use strict";

const { test, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const User = require("../models/user");
const { updateUser } = require("../controllers/user");

// Donnees fictives
const USER_ID = "507f1f77bcf86cd799439011";

const OLD_PASSWORD = "hash-bcrypt-existant-fictif";
const NEW_PASSWORD = "NouveauMotDePasse123!";

const VALID_UPDATE = {
    name: "Utilisateur modifie",
    email: "modification@example.com"
};

// Simulation du contexte Express
function creerContexte(body, params = { id: USER_ID }) {

    const req = {
        body,
        params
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
function simulerModification({
    utilisateurAbsent = false,
    existingUser = null,
    findError = null,
    existsError = null,
    saveError = null
} = {}) {

    let passwordAvantSave;

    const utilisateur = {

        _id: new mongoose.Types.ObjectId(USER_ID),

        name: "Utilisateur initial",

        email: "initial@example.com",

        password: OLD_PASSWORD,

        createdAt: new Date("2026-01-01"),

        updatedAt: new Date("2026-01-01"),

        __v: 0,

        save: mock.fn(async function () {

            passwordAvantSave = this.password;

            if (saveError) {
                throw saveError;
            }

            // Simulation du hachage du nouveau mot de passe
            if (this.password !== OLD_PASSWORD) {
                this.password = "nouveau-hash-bcrypt-fictif";
            }

            this.updatedAt = new Date("2026-01-02");

            return this;
        })
    };

    const query = {

        select: mock.fn(async function () {

            if (findError) {
                throw findError;
            }

            return utilisateurAbsent
                ? null
                : utilisateur;
        })
    };

    const findMock = mock.method(
        User,
        "findById",
        () => query
    );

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

    return {
        utilisateur,
        query,
        findMock,
        existsMock,
        getPasswordAvantSave: () => passwordAvantSave
    };
}

// Verification commune des donnees invalides
async function verifierDonneesInvalides(
    body,
    params = { id: USER_ID }
) {

    const {
        utilisateur,
        findMock,
        existsMock
    } = simulerModification();

    const { req, res, next } = creerContexte(
        body,
        params
    );

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(typeof res.body.error, "string");

    // Aucune operation MongoDB ne doit etre effectuee
    assert.equal(findMock.mock.callCount(), 0);
    assert.equal(existsMock.mock.callCount(), 0);
    assert.equal(utilisateur.save.mock.callCount(), 0);
    assert.equal(next.mock.callCount(), 0);
}

// Restauration des fonctions apres chaque test
afterEach(() => {
    mock.restoreAll();
});


// ==========================================
// MODIFICATION ET CONFIDENTIALITE
// ==========================================

// Test 1
test("updateUser modifie un utilisateur valide", async () => {

    const {
        utilisateur,
        query,
        findMock
    } = simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.id, USER_ID);
    assert.equal(res.body.name, VALID_UPDATE.name);
    assert.equal(res.body.email, VALID_UPDATE.email);

    assert.deepEqual(
        findMock.mock.calls[0].arguments,
        [USER_ID]
    );

    assert.deepEqual(
        query.select.mock.calls[0].arguments,
        ["+password +tokenVersion"]
    );

    assert.equal(utilisateur.save.mock.callCount(), 1);
    assert.equal(next.mock.callCount(), 0);
});

// Test 2
test("updateUser normalise le nom", async () => {

    simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE,
        name: "  Utilisateur modifie  "
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.name, "Utilisateur modifie");
});

// Test 3
test("updateUser normalise l'adresse email", async () => {

    simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE,
        email: "  MODIFICATION@EXAMPLE.COM  "
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.equal(
        res.body.email,
        "modification@example.com"
    );
});

// Test 4
test("updateUser conserve le mot de passe existant", async () => {

    const {
        utilisateur,
        getPasswordAvantSave
    } = simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(getPasswordAvantSave(), OLD_PASSWORD);
    assert.equal(utilisateur.password, OLD_PASSWORD);
});

// Test 5
test("updateUser transmet le nouveau mot de passe a save", async () => {

    const {
        utilisateur,
        getPasswordAvantSave
    } = simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE,
        password: NEW_PASSWORD
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.equal(
        getPasswordAvantSave(),
        NEW_PASSWORD
    );

    assert.equal(
        utilisateur.password,
        "nouveau-hash-bcrypt-fictif"
    );

    assert.equal(utilisateur.save.mock.callCount(), 1);
});

// Test 6
test("updateUser ne retourne aucun mot de passe", async () => {

    simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE,
        password: NEW_PASSWORD
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.equal(
        Object.hasOwn(res.body, "password"),
        false
    );

    const response = JSON.stringify(res.body);

    assert.equal(response.includes(OLD_PASSWORD), false);
    assert.equal(response.includes(NEW_PASSWORD), false);

    assert.equal(
        response.includes("nouveau-hash-bcrypt-fictif"),
        false
    );
});

// Test 7
test("updateUser exclut les champs internes", async () => {

    simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);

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

// Test 8
test("updateUser interdit la mise en cache", async () => {

    simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
});


// ==========================================
// VALIDATION DES DONNEES
// ==========================================

// Test 9
test("updateUser refuse un identifiant invalide", async () => {

    await verifierDonneesInvalides(
        { ...VALID_UPDATE },
        { id: "identifiant-invalide" }
    );
});

// Test 10
test("updateUser refuse un identifiant absent", async () => {

    await verifierDonneesInvalides(
        { ...VALID_UPDATE },
        {}
    );
});

// Test 11
test("updateUser refuse un corps absent", async () => {

    await verifierDonneesInvalides(undefined);
});

// Test 12
test("updateUser refuse un tableau", async () => {

    await verifierDonneesInvalides([VALID_UPDATE]);
});

// Test 13
test("updateUser refuse une chaine", async () => {

    await verifierDonneesInvalides("donnees-invalides");
});

// Test 14
test("updateUser refuse le champ isAdmin", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        isAdmin: true
    });
});

// Test 15
test("updateUser refuse un identifiant impose", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        _id: USER_ID
    });
});

// Test 16
test("updateUser refuse un nom absent", async () => {

    const body = { ...VALID_UPDATE };

    delete body.name;

    await verifierDonneesInvalides(body);
});

// Test 17
test("updateUser refuse un email absent", async () => {

    const body = { ...VALID_UPDATE };

    delete body.email;

    await verifierDonneesInvalides(body);
});

// Test 18
test("updateUser refuse un nom trop court", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        name: "A"
    });
});

// Test 19
test("updateUser refuse un nom trop long", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        name: "A".repeat(101)
    });
});

// Test 20
test("updateUser refuse un email invalide", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        email: "adresse-invalide"
    });
});

// Test 21
test("updateUser refuse un mot de passe trop court", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        password: "Court123!"
    });
});

// Test 22
test("updateUser refuse un mot de passe de plus de 72 octets", async () => {

    const password = "\u00e9".repeat(37);

    assert.equal(Buffer.byteLength(password, "utf8"), 74);

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        password
    });
});

// Test 23
test("updateUser refuse un mot de passe vide", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        password: ""
    });
});

// Test 24
test("updateUser refuse un mot de passe de type incorrect", async () => {

    await verifierDonneesInvalides({
        ...VALID_UPDATE,
        password: 123456789012
    });
});


// ==========================================
// UTILISATEURS ET DOUBLONS
// ==========================================

// Test 25
test("updateUser retourne 404 si utilisateur introuvable", async () => {

    const {
        utilisateur,
        existsMock
    } = simulerModification({
        utilisateurAbsent: true
    });

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 404);

    assert.deepEqual(res.body, {
        error: "Utilisateur introuvable"
    });

    assert.equal(existsMock.mock.callCount(), 0);
    assert.equal(utilisateur.save.mock.callCount(), 0);
    assert.equal(next.mock.callCount(), 0);
});

// Test 26
test("updateUser permet de conserver sa propre adresse email", async () => {

    const {
        utilisateur,
        existsMock
    } = simulerModification();

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE,
        email: utilisateur.email
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.email, "initial@example.com");

    assert.deepEqual(
        existsMock.mock.calls[0].arguments,
        [{
            email: "initial@example.com",
            _id: { $ne: utilisateur._id }
        }]
    );

    assert.equal(utilisateur.save.mock.callCount(), 1);
});

// Test 27
test("updateUser refuse une adresse email deja utilisee", async () => {

    const { utilisateur } = simulerModification({
        existingUser: {
            _id: new mongoose.Types.ObjectId()
        }
    });

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 409);

    assert.deepEqual(res.body, {
        error: "Cette adresse e-mail est déjà utilisée"
    });

    assert.equal(utilisateur.save.mock.callCount(), 0);
    assert.equal(next.mock.callCount(), 0);
});

// Test 28
test("updateUser intercepte une violation de l'index unique", async () => {

    const erreur = new Error("Duplicate key");

    erreur.code = 11000;

    const { utilisateur } = simulerModification({
        saveError: erreur
    });

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 409);

    assert.deepEqual(res.body, {
        error: "Cette adresse e-mail est déjà utilisée"
    });

    assert.equal(utilisateur.save.mock.callCount(), 1);
    assert.equal(next.mock.callCount(), 0);
});


// ==========================================
// GESTION DES ERREURS
// ==========================================

// Test 29
test("updateUser intercepte les erreurs de validation Mongoose", async () => {

    const erreur = new mongoose.Error.ValidationError();

    simulerModification({
        saveError: erreur
    });

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(res.statusCode, 400);

    assert.deepEqual(res.body, {
        error: "Données utilisateur invalides"
    });

    assert.equal(next.mock.callCount(), 0);
});

// Test 30
test("updateUser transmet les erreurs MongoDB inattendues", async () => {

    const erreur = new Error("Erreur MongoDB simulee");

    const {
        utilisateur,
        existsMock
    } = simulerModification({
        findError: erreur
    });

    const { req, res, next } = creerContexte({
        ...VALID_UPDATE
    });

    await updateUser(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
    assert.equal(existsMock.mock.callCount(), 0);
    assert.equal(utilisateur.save.mock.callCount(), 0);
});