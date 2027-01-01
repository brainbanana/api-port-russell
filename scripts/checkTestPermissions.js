"use strict";

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");


// ==========================================
// VERIFICATION DES PERMISSIONS MONGODB
// ==========================================

async function checkTestPermissions() {

    try {

        // Verification de l'environnement
        if (process.env.NODE_ENV !== "test") {

            throw new Error(
                "Environnement de test obligatoire"
            );
        }

        const uri = process.env.MONGODB_TEST_URI;

        if (!uri) {

            throw new Error(
                "Variable MONGODB_TEST_URI manquante"
            );
        }

        const parsedUri = new URL(uri);

        // Protection de la base principale
        if (
            parsedUri.protocol !== "mongodb+srv:" ||
            parsedUri.username !== "port_russell_test_app" ||
            parsedUri.pathname !== "/port_russell_test"
        ) {

            throw new Error(
                "Configuration de test invalide"
            );
        }

        await mongoose.connect(uri, {

            serverSelectionTimeoutMS: 10000
        });

        const db = mongoose.connection.db;

        assert.equal(
            db.databaseName,
            "port_russell_test"
        );

        console.log("Connexion de test validee.");


        // ==========================================
        // TEST 1 - LECTURE AUTORISEE
        // ==========================================

        const collection = db.collection(
            "permission_checks"
        );

        await collection.findOne({});

        console.log(
            "[OK] Lecture autorisee dans port_russell_test"
        );


        // ==========================================
        // TEST 2 - ECRITURE AUTORISEE
        // ==========================================

        const testId = randomUUID();

        const insertion = await collection.insertOne({

            _id: testId,
            purpose: "verification-permissions",
            createdAt: new Date()
        });

        try {

            assert.equal(
                insertion.acknowledged,
                true
            );

            const document = await collection.findOne({

                _id: testId
            });

            assert.ok(document);

            assert.equal(
                document.purpose,
                "verification-permissions"
            );

            console.log(
                "[OK] Ecriture autorisee dans port_russell_test"
            );

        } finally {

            // ==========================================
            // TEST 3 - NETTOYAGE DU DOCUMENT DE TEST
            // ==========================================

            const suppression = await collection.deleteOne({

                _id: testId
            });

            assert.equal(
                suppression.deletedCount,
                1
            );

            console.log(
                "[OK] Document temporaire supprime"
            );
        }


        // ==========================================
        // TEST 4 - ISOLATION DE LA BASE PRINCIPALE
        // ==========================================

        const client = mongoose.connection.getClient();

        const mainDatabase = client.db(
            "port_russell"
        );

        let accessDenied = false;

        try {

            await mainDatabase
                .collection("users")
                .findOne(
                    {},
                    {
                        projection: { _id: 1 }
                    }
                );

        } catch (error) {

            console.log("Diagnostic MongoDB :");
            console.log("Type :", error.name);
            console.log("Code :", error.code);
            console.log("Nom du code :", error.codeName);

            const message = error.message || "";

            console.log("Message MongoDB :", message);

            const isAuthorizationError =
            /not authorized|unauthorized|not permitted|permission denied|not allowed to do action/i
                .test(message);

            console.log(
                "Refus d'autorisation detecte :",
                isAuthorizationError
            );

            accessDenied =
                error.code === 13 ||
                (
                    error.code === 8000 &&
                    isAuthorizationError
                );
        }

        assert.equal(

            accessDenied,

            true,

           "Le refus d'acces a la base principale n'a pas ete confirme"
        );

        console.log(
            "[OK] Lecture refusee dans port_russell"
        );

        console.log("");
        console.log("4 verifications reussies.");
        console.log("Isolation des acces validee.");

    } catch (error) {

        console.error(
            "Echec de la verification des permissions."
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

        await mongoose.disconnect();

        console.log("Connexion MongoDB fermee.");
    }
}

checkTestPermissions();