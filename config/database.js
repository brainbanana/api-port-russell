'use strict';

const mongoose = require('mongoose');

/**
 * Établit la connexion à la base de données MongoDB.
 */
async function connectDatabase() {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
        throw new Error(
            'La variable MONGODB_URI est manquante.'
        );
    }

    try {
        await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 10000
        });

        console.log('Connexion à MongoDB réussie.');
        console.log(
            `Base de données : ${mongoose.connection.name}`
        );

    } catch (error) {
        console.error(
            'Impossible de se connecter à MongoDB.'
        );

        throw error;
    }
}

module.exports = connectDatabase;