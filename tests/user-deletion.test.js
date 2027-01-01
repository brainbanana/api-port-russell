"use strict";

const {
    test,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const User = require("../models/user");
const UserLock = require("../models/userLock");

const {
    deleteUserSafely
} = require("../services/userDeletion");


// ==========================================
// DONNEES FICTIVES
// ==========================================

const REQUESTER_ID = "507f1f77bcf86cd799439011";
const TARGET_ID = "507f1f77bcf86cd799439012";


// ==========================================
// SIMULATION DE MONGODB
// ==========================================

function simulerTransaction(options = {}) {

    const operations = [];

    const configuration = {

        lockMatchedCount: 1,
        lockModifiedCount: 1,
        requesterExists: true,
        targetExists: true,
        userCount: 2,
        deletedUser: {
            _id: TARGET_ID
        },
        error: null,

        ...options
    };

    const session = {

        withTransaction: mock.fn(
            async (callback) => {

                return await callback();
            }
        ),

        endSession: mock.fn(
            async () => {}
        )
    };

    const startSessionMock = mock.method(

        mongoose,

        "startSession",

        async () => session
    );

    const lockMock = mock.method(

        UserLock,

        "updateOne",

        async () => {

            operations.push("lock");

            if (configuration.error) {

                throw configuration.error;
            }

            return {
                acknowledged: true,
                matchedCount:
                    configuration.lockMatchedCount,
                modifiedCount:
                    configuration.lockModifiedCount
            };
        }
    );

    const existsMock = mock.method(

        User,

        "exists",

        (filter) => ({

            session: async (receivedSession) => {

                assert.equal(
                    receivedSession,
                    session
                );

                if (filter._id === REQUESTER_ID) {

                    operations.push("requester");

                    return configuration.requesterExists
                        ? { _id: REQUESTER_ID }
                        : null;
                }

                assert.equal(
                    filter._id,
                    TARGET_ID
                );

                operations.push("target");

                return configuration.targetExists
                    ? { _id: TARGET_ID }
                    : null;
            }
        })
    );

    const countMock = mock.method(

        User,

        "countDocuments",

        () => ({

            session: async (receivedSession) => {

                assert.equal(
                    receivedSession,
                    session
                );

                operations.push("count");

                return configuration.userCount;
            }
        })
    );

    const deleteMock = mock.method(

        User,

        "findByIdAndDelete",

        (id) => {

            assert.equal(id, TARGET_ID);

            return {

                select(fields) {

                    assert.equal(fields, "_id");

                    return this;
                },

                async session(receivedSession) {

                    assert.equal(
                        receivedSession,
                        session
                    );

                    operations.push("delete");

                    return configuration.deletedUser;
                }
            };
        }
    );

    return {

        session,
        operations,
        startSessionMock,
        lockMock,
        existsMock,
        countMock,
        deleteMock
    };
}


// ==========================================
// NETTOYAGE DES SIMULATIONS
// ==========================================

afterEach(() => {

    mock.restoreAll();
});


// ==========================================
// VALIDATION DES IDENTIFIANTS
// ==========================================

// Test 1
test("Un identifiant cible invalide est refuse", async () => {

    const simulation = simulerTransaction();

    const result = await deleteUserSafely(
        "identifiant-invalide",
        REQUESTER_ID
    );

    assert.equal(result.status, 400);

    assert.equal(
        simulation.startSessionMock.mock.callCount(),
        0
    );
});

// Test 2
test("Un identifiant demandeur invalide est refuse", async () => {

    const simulation = simulerTransaction();

    const result = await deleteUserSafely(
        TARGET_ID,
        "identifiant-invalide"
    );

    assert.equal(result.status, 401);

    assert.equal(
        simulation.startSessionMock.mock.callCount(),
        0
    );
});

// Test 3
test("Un utilisateur ne peut pas supprimer son propre compte", async () => {

    const simulation = simulerTransaction();

    const result = await deleteUserSafely(
        REQUESTER_ID,
        REQUESTER_ID
    );

    assert.equal(result.status, 409);

    assert.equal(
        simulation.startSessionMock.mock.callCount(),
        0
    );
});

// Test 4
test("Les majuscules ne permettent pas de contourner la protection", async () => {

    const simulation = simulerTransaction();

    const result = await deleteUserSafely(
        REQUESTER_ID.toUpperCase(),
        REQUESTER_ID
    );

    assert.equal(result.status, 409);

    assert.equal(
        simulation.startSessionMock.mock.callCount(),
        0
    );
});


// ==========================================
// VALIDATION DU VERROU
// ==========================================

// Test 5
test("Une transaction sans verrou disponible est refusee", async () => {

    const simulation = simulerTransaction({

        lockMatchedCount: 0,
        lockModifiedCount: 0
    });

    await assert.rejects(

        () => deleteUserSafely(
            TARGET_ID,
            REQUESTER_ID
        ),

        /Verrou utilisateur indisponible/
    );

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        0
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});

// Test 6
test("Une transaction sans modification du verrou est refusee", async () => {

    const simulation = simulerTransaction({

        lockMatchedCount: 1,
        lockModifiedCount: 0
    });

    await assert.rejects(

        () => deleteUserSafely(
            TARGET_ID,
            REQUESTER_ID
        ),

        /Verrou utilisateur indisponible/
    );

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        0
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});


// ==========================================
// REGLES METIER
// ==========================================

// Test 7
test("Un demandeur supprime ne peut plus supprimer un utilisateur", async () => {

    const simulation = simulerTransaction({

        requesterExists: false
    });

    const result = await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.equal(result.status, 401);

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        0
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});

// Test 8
test("Un utilisateur cible introuvable retourne 404", async () => {

    const simulation = simulerTransaction({

        targetExists: false
    });

    const result = await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.equal(result.status, 404);

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        0
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});

// Test 9
test("La protection du dernier compte retourne 409", async () => {

    const simulation = simulerTransaction({

        userCount: 1
    });

    const result = await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.equal(result.status, 409);

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        0
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});

// Test 10
test("Un utilisateur absent lors de la suppression retourne 404", async () => {

    const simulation = simulerTransaction({

        deletedUser: null
    });

    const result = await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.equal(result.status, 404);

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        1
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});

// Test 11
test("Une suppression autorisee retourne 200", async () => {

    const simulation = simulerTransaction();

    const result = await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.deepEqual(result, {

        status: 200,
        message: "Utilisateur supprimé avec succès"
    });

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        1
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});


// ==========================================
// VALIDATION DE LA TRANSACTION
// ==========================================

// Test 12
test("La transaction utilise les parametres de securite attendus", async () => {

    const simulation = simulerTransaction();

    await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.equal(
        simulation.session.withTransaction.mock.callCount(),
        1
    );

    const transactionOptions =
        simulation.session.withTransaction
            .mock.calls[0].arguments[1];

    assert.deepEqual(transactionOptions, {

        readPreference: "primary",

        readConcern: {
            level: "snapshot"
        },

        writeConcern: {
            w: "majority"
        }
    });
});

// Test 13
test("Toutes les operations utilisent la meme session MongoDB", async () => {

    const simulation = simulerTransaction();

    await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.deepEqual(

        simulation.lockMock.mock.calls[0].arguments,

        [
            {
                _id: "user-deletion"
            },

            {
                $inc: {
                    version: 1
                }
            },

            {
                session: simulation.session
            }
        ]
    );

    assert.equal(
        simulation.existsMock.mock.callCount(),
        2
    );

    assert.equal(
        simulation.countMock.mock.callCount(),
        1
    );

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        1
    );
});

// Test 14
test("Le verrou est acquis avant toutes les autres operations", async () => {

    const simulation = simulerTransaction();

    await deleteUserSafely(
        TARGET_ID,
        REQUESTER_ID
    );

    assert.deepEqual(

        simulation.operations,

        [
            "lock",
            "requester",
            "target",
            "count",
            "delete"
        ]
    );
});


// ==========================================
// GESTION DES ERREURS
// ==========================================

// Test 15
test("Une erreur MongoDB est transmise et la session est fermee", async () => {

    const erreur = new Error(
        "Erreur MongoDB simulee"
    );

    const simulation = simulerTransaction({

        error: erreur
    });

    await assert.rejects(

        () => deleteUserSafely(
            TARGET_ID,
            REQUESTER_ID
        ),

        (error) => {

            assert.equal(error, erreur);

            return true;
        }
    );

    assert.equal(
        simulation.deleteMock.mock.callCount(),
        0
    );

    assert.equal(
        simulation.session.endSession.mock.callCount(),
        1
    );
});

// Test 16
test("Un echec de creation de session est transmis", async () => {

    const erreur = new Error(
        "Session MongoDB indisponible"
    );

    mock.method(

        mongoose,

        "startSession",

        async () => {

            throw erreur;
        }
    );

    await assert.rejects(

        () => deleteUserSafely(
            TARGET_ID,
            REQUESTER_ID
        ),

        (error) => {

            assert.equal(error, erreur);

            return true;
        }
    );
});