"use strict";

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");

const User = require("../models/user");
const UserLock = require("../models/userLock");

const {
    initializeUserLock
} = require("../services/userLock");

const {
    deleteUserSafely
} = require("../services/userDeletion");


// ==========================================
// TESTS TRANSACTIONNELS REELS
// ==========================================

async function testUserDeletionTransactions() {

    const createdUserIds = [];

    let cleanupAllowed = false;

    try {

        // ==========================================
        // SECURISATION DE LA CONNEXION
        // ==========================================

        assert.equal(
            process.env.NODE_ENV,
            "test"
        );

        const uri = process.env.MONGODB_TEST_URI;

        assert.ok(uri);

        const parsedUri = new URL(uri);

        assert.equal(
            parsedUri.protocol,
            "mongodb+srv:"
        );

        assert.equal(
            parsedUri.username,
            "port_russell_test_app"
        );

        assert.equal(
            parsedUri.pathname,
            "/port_russell_test"
        );

        await mongoose.connect(uri, {

            serverSelectionTimeoutMS: 10000,
            autoCreate: false,
            autoIndex: false
        });

        assert.equal(
            mongoose.connection.name,
            "port_russell_test"
        );

        console.log("[OK] Connexion de test securisee");


        // ==========================================
        // VERIFICATION DE LA BASE DE TEST
        // ==========================================

        assert.equal(
            await User.countDocuments(),
            0,
            "La collection users doit etre vide"
        );

        assert.equal(
            await UserLock.countDocuments(),
            0,
            "La collection user_locks doit etre vide"
        );

        console.log("[OK] Base de test disponible");


        // Creation des collections et des index
        await User.createCollection();
        await User.createIndexes();

        await UserLock.createCollection();

        cleanupAllowed = true;


        // ==========================================
        // TEST 1 - INITIALISATION DU VERROU
        // ==========================================

        await initializeUserLock();

        const initialLock = await UserLock.findById(
            "user-deletion"
        ).lean();

        assert.ok(initialLock);

        assert.equal(initialLock.version, 0);

        assert.equal(
            await UserLock.countDocuments(),
            1
        );

        console.log("[OK] Test 1 - Verrou initialise");


        // ==========================================
        // CREATION DES UTILISATEURS FICTIFS
        // ==========================================

        async function createTestUser(name) {

            const user = new User({

                name,

                email: `${randomUUID()}@example.test`,

                password: randomBytes(24).toString("hex")
            });

            createdUserIds.push(user._id);

            await user.save();

            return user._id.toString();
        }

        const userA = await createTestUser(
            "Utilisateur Test A"
        );

        const userB = await createTestUser(
            "Utilisateur Test B"
        );

        const userC = await createTestUser(
            "Utilisateur Test C"
        );

        assert.equal(
            await User.countDocuments(),
            3
        );

        console.log("[OK] Trois utilisateurs fictifs crees");


        // ==========================================
        // TEST 2 - AUTO-SUPPRESSION INTERDITE
        // ==========================================

        const selfDeletion = await deleteUserSafely(
            userA,
            userA
        );

        assert.equal(selfDeletion.status, 409);

        assert.equal(
            await User.countDocuments(),
            3
        );

        console.log("[OK] Test 2 - Auto-suppression refusee");


        // ==========================================
        // TEST 3 - SUPPRESSION NORMALE
        // ==========================================

        const normalDeletion = await deleteUserSafely(
            userC,
            userA
        );

        assert.equal(normalDeletion.status, 200);

        assert.equal(
            await User.exists({ _id: userC }),
            null
        );

        assert.equal(
            await User.countDocuments(),
            2
        );

        console.log("[OK] Test 3 - Suppression normale");


        // ==========================================
        // TEST 4 - REINITIALISATION DU VERROU
        // ==========================================

        const lockBefore = await UserLock.findById(
            "user-deletion"
        ).lean();

        assert.ok(lockBefore.version > 0);

        await initializeUserLock();

        const lockAfter = await UserLock.findById(
            "user-deletion"
        ).lean();

        assert.equal(
            lockAfter.version,
            lockBefore.version
        );

        assert.equal(
            await UserLock.countDocuments(),
            1
        );

        console.log("[OK] Test 4 - Version du verrou conservee");


        // ==========================================
        // TEST 5 - SUPPRESSIONS CONCURRENTES
        // ==========================================

        console.log("Lancement des suppressions concurrentes...");

        const results = await Promise.allSettled([

            deleteUserSafely(userB, userA),

            deleteUserSafely(userA, userB)
        ]);

        assert.ok(
            results.every(
                result => result.status === "fulfilled"
            ),
            "Une transaction a echoue de maniere inattendue"
        );

        const statuses = results
            .map(result => result.value.status)
            .sort((a, b) => a - b);

        assert.deepEqual(
            statuses,
            [200, 401]
        );

        console.log(
            "Statuts obtenus :",
            statuses
        );

        console.log("[OK] Test 5 - Suppressions concurrentes");


        // ==========================================
        // TEST 6 - PROTECTION DU COMPTE RESTANT
        // ==========================================

        const remainingUsers = await User.find()
            .select("_id")
            .lean();

        assert.equal(
            remainingUsers.length,
            1
        );

        const survivorId =
            remainingUsers[0]._id.toString();

        assert.ok(
            [userA, userB].includes(survivorId)
        );

        console.log("[OK] Test 6 - Un utilisateur restant");


        // ==========================================
        // TEST 7 - UTILISATEUR SUPPRIME
        // ==========================================

        const deletedUserId =
            survivorId === userA ? userB : userA;

        const deletedRequester = await deleteUserSafely(
            survivorId,
            deletedUserId
        );

        assert.equal(
            deletedRequester.status,
            401
        );

        assert.equal(
            await User.countDocuments(),
            1
        );

        console.log("[OK] Test 7 - Utilisateur supprime refuse");


        // ==========================================
        // TEST 8 - ANNULATION D'UNE TRANSACTION
        // ==========================================

        const beforeRollback = await UserLock.findById(
            "user-deletion"
        ).lean();

        const session = await mongoose.startSession();

        const simulatedError = new Error(
            "Erreur volontaire pour tester le rollback"
        );

        try {

            await assert.rejects(

                () => session.withTransaction(

                    async () => {

                        const update = await UserLock.updateOne(

                            { _id: "user-deletion" },

                            { $inc: { version: 1 } },

                            { session }
                        );

                        assert.equal(
                            update.modifiedCount,
                            1
                        );

                        throw simulatedError;
                    }
                ),

                error => error === simulatedError
            );

        } finally {

            await session.endSession();
        }

        const afterRollback = await UserLock.findById(
            "user-deletion"
        ).lean();

        assert.equal(
            afterRollback.version,
            beforeRollback.version
        );

        console.log("[OK] Test 8 - Rollback transactionnel");


        // ==========================================
        // RESULTAT FINAL
        // ==========================================

        console.log("");
        console.log("8 tests transactionnels reussis.");
        console.log("Protection concurrente validee.");

    } catch (error) {

        console.error(
            "Echec des tests transactionnels."
        );

        console.error(
            "Type d'erreur :",
            error.name
        );

        if (error.name === "AssertionError") {

            console.error(
                "Detail :",
                error.message
            );
        }

        if (typeof error.code === "number") {

            console.error(
                "Code MongoDB :",
                error.code
            );
        }

        process.exitCode = 1;

    } finally {

        try {

            if (
                cleanupAllowed &&
                mongoose.connection.readyState === 1 &&
                mongoose.connection.name === "port_russell_test"
            ) {

                await User.deleteMany({

                    _id: {
                        $in: createdUserIds
                    }
                });

                await UserLock.deleteOne({

                    _id: "user-deletion"
                });

                assert.equal(
                    await User.countDocuments(),
                    0
                );

                assert.equal(
                    await UserLock.countDocuments(),
                    0
                );

                console.log("[OK] Donnees temporaires nettoyees");
            }

        } catch (error) {

            console.error(
                "Echec du nettoyage :",
                error.name
            );

            process.exitCode = 1;

        } finally {

            await mongoose.disconnect();

            console.log("Connexion MongoDB fermee.");
        }
    }
}

testUserDeletionTransactions();