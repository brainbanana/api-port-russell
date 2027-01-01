"use strict";

const mongoose = require("mongoose");


// ==========================================
// VERIFICATION DE LA BASE DE TEST
// ==========================================

async function checkTestDatabase() {

    try {

        // Verification de l'environnement
        if (process.env.NODE_ENV !== "test") {

            throw new Error(
                "Environnement de test obligatoire"
            );
        }

        // Recuperation de la chaine de connexion
        const uri = process.env.MONGODB_TEST_URI;

        if (!uri) {

            throw new Error(
                "La variable MONGODB_TEST_URI est manquante"
            );
        }

        // Verification des identifiants de connexion
        const parsedUri = new URL(uri);

        if (
            parsedUri.protocol !== "mongodb+srv:" ||
            parsedUri.username !== "port_russell_test_app" ||
            parsedUri.pathname !== "/port_russell_test"
        ) {

            throw new Error(
                "Connexion refusee : configuration de test invalide"
            );
        }

        console.log("Configuration de test validee.");

        // Connexion a MongoDB
        await mongoose.connect(uri, {

            serverSelectionTimeoutMS: 10000
        });

        // Verification de la base effectivement utilisee
        if (
            mongoose.connection.name !== "port_russell_test"
        ) {

            throw new Error(
                "La base connectee est incorrecte"
            );
        }

        // Verification de la communication avec MongoDB
        const result = await mongoose.connection.db.command({
            ping: 1
        });

        if (result.ok !== 1) {

            throw new Error(
                "Le serveur MongoDB ne repond pas correctement"
            );
        }

        console.log("Connexion MongoDB reussie.");
        console.log(
            "Base de donnees :",
            mongoose.connection.name
        );
        console.log(
            "Environnement :",
            process.env.NODE_ENV
        );
        console.log("Ping MongoDB : OK");

    } catch (error) {

        console.error(
            "Echec de la verification MongoDB."
        );

        console.error(
            "Type d'erreur :",
            error.name
        );

        process.exitCode = 1;

    } finally {

        await mongoose.disconnect();

        console.log("Connexion MongoDB fermee.");
    }
}

checkTestDatabase();