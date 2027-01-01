"use strict";

const {
    test,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");

const UserLock = require("../models/userLock");

const {
    initializeUserLock
} = require("../services/userLock");


// ==========================================
// NETTOYAGE DES SIMULATIONS
// ==========================================

afterEach(() => {

    mock.restoreAll();
});


// ==========================================
// VALIDATION DU MODELE
// ==========================================

// Test 1
test("Le modele utilise la collection user_locks", () => {

    assert.equal(
        UserLock.collection.name,
        "user_locks"
    );
});

// Test 2
test("Un nouveau verrou possede la version 0", async () => {

    const lock = new UserLock({
        _id: "user-deletion"
    });

    assert.equal(lock.version, 0);

    await assert.doesNotReject(
        () => lock.validate()
    );
});

// Test 3
test("Un identifiant de verrou incorrect est refuse", async () => {

    const lock = new UserLock({
        _id: "verrou-invalide"
    });

    await assert.rejects(

        () => lock.validate(),

        (erreur) => {

            assert.ok(erreur.errors._id);

            return true;
        }
    );
});

// Test 4
test("Une version negative du verrou est refusee", async () => {

    const lock = new UserLock({
        _id: "user-deletion",
        version: -1
    });

    await assert.rejects(

        () => lock.validate(),

        (erreur) => {

            assert.ok(erreur.errors.version);

            return true;
        }
    );
});


// ==========================================
// INITIALISATION DU VERROU
// ==========================================

// Test 5
test("Le service initialise le verrou avec un upsert", async () => {

    const updateMock = mock.method(

        UserLock,

        "updateOne",

        async () => ({
            acknowledged: true,
            matchedCount: 0,
            modifiedCount: 0,
            upsertedCount: 1
        })
    );

    await initializeUserLock();

    assert.equal(
        updateMock.mock.callCount(),
        1
    );

    assert.deepEqual(

        updateMock.mock.calls[0].arguments,

        [
            {
                _id: "user-deletion"
            },

            {
                $setOnInsert: {
                    version: 0
                }
            },

            {
                upsert: true,
                runValidators: true
            }
        ]
    );
});

// Test 6
test("Une nouvelle initialisation conserve la version existante", async () => {

    const document = {
        _id: "user-deletion",
        version: 15
    };

    const updateMock = mock.method(

        UserLock,

        "updateOne",

        async (filter, update) => {

            assert.equal(
                filter._id,
                document._id
            );

            assert.deepEqual(
                update,
                {
                    $setOnInsert: {
                        version: 0
                    }
                }
            );

            return {
                acknowledged: true,
                matchedCount: 1,
                modifiedCount: 0,
                upsertedCount: 0
            };
        }
    );

    await initializeUserLock();
    await initializeUserLock();

    assert.equal(
        updateMock.mock.callCount(),
        2
    );

    assert.equal(document.version, 15);
});

// Test 7
test("Un conflit de creation simultanee est accepte si le verrou existe", async () => {

    const erreur = new Error(
        "Duplicate key"
    );

    erreur.code = 11000;

    mock.method(

        UserLock,

        "updateOne",

        async () => {

            throw erreur;
        }
    );

    const existsMock = mock.method(

        UserLock,

        "exists",

        async () => ({
            _id: "user-deletion"
        })
    );

    await assert.doesNotReject(
        () => initializeUserLock()
    );

    assert.equal(
        existsMock.mock.callCount(),
        1
    );

    assert.deepEqual(

        existsMock.mock.calls[0].arguments[0],

        {
            _id: "user-deletion"
        }
    );
});

// Test 8
test("Une erreur MongoDB inattendue est transmise", async () => {

    const erreur = new Error(
        "Connexion MongoDB indisponible"
    );

    mock.method(

        UserLock,

        "updateOne",

        async () => {

            throw erreur;
        }
    );

    await assert.rejects(

        () => initializeUserLock(),

        (error) => {

            assert.equal(error, erreur);

            return true;
        }
    );
});