"use strict";

const { test, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const User = require("../models/user");

const {
    getUsers,
    getUserById
} = require("../controllers/user");

// Identifiants fictifs
const USER_ID = "507f1f77bcf86cd799439011";
const SECOND_USER_ID = "507f1f77bcf86cd799439012";

// Champs autorisés
const PUBLIC_FIELDS = "_id name email createdAt updatedAt";

// Création d'un utilisateur fictif
function creerUtilisateur(
    id = USER_ID,
    name = "Capitainerie Russell"
) {

    return {
        _id: new mongoose.Types.ObjectId(id),
        name,
        email: "capitainerie@example.com",
        password: "hash-bcrypt-fictif",
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-02"),
        __v: 0
    };
}

// Simulation du contexte Express
function creerContexte(params = {}) {

    const req = {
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

// Simulation de la recherche de plusieurs utilisateurs
function simulerListe(utilisateurs = [], erreur = null) {

    const query = {

        select: mock.fn(function () {
            return this;
        }),

        sort: mock.fn(function () {
            return this;
        }),

        lean: mock.fn(async function () {

            if (erreur) {
                throw erreur;
            }

            return utilisateurs;
        })
    };

    mock.method(User, "find", () => query);

    return query;
}

// Simulation de la recherche d'un utilisateur
function simulerRecherche(utilisateur = null, erreur = null) {

    const query = {

        select: mock.fn(function () {
            return this;
        }),

        lean: mock.fn(async function () {

            if (erreur) {
                throw erreur;
            }

            return utilisateur;
        })
    };

    mock.method(User, "findById", () => query);

    return query;
}

// Restauration des fonctions après chaque test
afterEach(() => {
    mock.restoreAll();
});


// ==========================================
// TESTS DE GET /users
// ==========================================

// Test 1
test("getUsers retourne plusieurs utilisateurs", async () => {

    simulerListe([
        creerUtilisateur(),
        creerUtilisateur(SECOND_USER_ID, "Second utilisateur")
    ]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.length, 2);
    assert.equal(next.mock.callCount(), 0);
});

// Test 2
test("getUsers retourne une liste vide", async () => {

    simulerListe([]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, []);
});

// Test 3
test("getUsers ne retourne aucun mot de passe", async () => {

    simulerListe([
        creerUtilisateur(),
        creerUtilisateur(SECOND_USER_ID)
    ]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    for (const user of res.body) {

        assert.equal(
            Object.hasOwn(user, "password"),
            false
        );
    }
});

// Test 4
test("getUsers exclut les champs internes", async () => {

    simulerListe([creerUtilisateur()]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.deepEqual(
        Object.keys(res.body[0]).sort(),
        [
            "id",
            "name",
            "email",
            "createdAt",
            "updatedAt"
        ].sort()
    );
});

// Test 5
test("getUsers convertit les identifiants en chaines", async () => {

    simulerListe([creerUtilisateur()]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(typeof res.body[0].id, "string");
    assert.equal(res.body[0].id, USER_ID);
});

// Test 6
test("getUsers selectionne uniquement les champs autorises", async () => {

    const query = simulerListe([]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(query.select.mock.callCount(), 1);

    assert.deepEqual(
        query.select.mock.calls[0].arguments,
        [PUBLIC_FIELDS]
    );
});

// Test 7
test("getUsers demande un tri alphabetique stable", async () => {

    const query = simulerListe([]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(query.sort.mock.callCount(), 1);

    assert.deepEqual(
        query.sort.mock.calls[0].arguments,
        [{ name: 1, _id: 1 }]
    );
});

// Test 8
test("getUsers interdit la mise en cache", async () => {

    simulerListe([creerUtilisateur()]);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
});

// Test 9
test("getUsers transmet les erreurs MongoDB", async () => {

    const erreur = new Error("Erreur MongoDB simulee");

    simulerListe([], erreur);

    const { req, res, next } = creerContexte();

    await getUsers(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
});


// ==========================================
// TESTS DE GET /users/:id
// ==========================================

// Test 10
test("getUserById retourne un utilisateur existant", async () => {

    const utilisateur = creerUtilisateur();

    const query = simulerRecherche(utilisateur);

    const { req, res, next } = creerContexte({
        id: USER_ID
    });

    await getUserById(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.deepEqual(res.body, {
        id: USER_ID,
        name: utilisateur.name,
        email: utilisateur.email,
        createdAt: utilisateur.createdAt,
        updatedAt: utilisateur.updatedAt
    });

    assert.deepEqual(
        User.findById.mock.calls[0].arguments,
        [USER_ID]
    );

    assert.deepEqual(
        query.select.mock.calls[0].arguments,
        [PUBLIC_FIELDS]
    );

    assert.equal(next.mock.callCount(), 0);
});

// Test 11
test("getUserById refuse un identifiant invalide", async () => {

    simulerRecherche();

    const { req, res, next } = creerContexte({
        id: "identifiant-invalide"
    });

    await getUserById(req, res, next);

    assert.equal(res.statusCode, 400);

    assert.deepEqual(res.body, {
        error: "Identifiant utilisateur invalide"
    });

    assert.equal(User.findById.mock.callCount(), 0);
});

// Test 12
test("getUserById refuse un identifiant absent", async () => {

    simulerRecherche();

    const { req, res, next } = creerContexte();

    await getUserById(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(User.findById.mock.callCount(), 0);
});

// Test 13
test("getUserById retourne 404 si utilisateur introuvable", async () => {

    simulerRecherche(null);

    const { req, res, next } = creerContexte({
        id: USER_ID
    });

    await getUserById(req, res, next);

    assert.equal(res.statusCode, 404);

    assert.deepEqual(res.body, {
        error: "Utilisateur introuvable"
    });
});

// Test 14
test("getUserById ne retourne pas le mot de passe", async () => {

    simulerRecherche(creerUtilisateur());

    const { req, res, next } = creerContexte({
        id: USER_ID
    });

    await getUserById(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.equal(
        Object.hasOwn(res.body, "password"),
        false
    );

    assert.equal(
        Object.hasOwn(res.body, "__v"),
        false
    );
});

// Test 15
test("getUserById interdit la mise en cache", async () => {

    simulerRecherche(creerUtilisateur());

    const { req, res, next } = creerContexte({
        id: USER_ID
    });

    await getUserById(req, res, next);

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
});

// Test 16
test("getUserById transmet les erreurs MongoDB", async () => {

    const erreur = new Error("Erreur MongoDB simulee");

    simulerRecherche(null, erreur);

    const { req, res, next } = creerContexte({
        id: USER_ID
    });

    await getUserById(req, res, next);

    assert.equal(next.mock.callCount(), 1);

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
});