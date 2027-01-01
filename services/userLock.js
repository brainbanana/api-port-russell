"use strict";

const UserLock = require("../models/userLock");

// ==========================================
// INITIALISATION DU VERROU UTILISATEUR
// ==========================================

async function initializeUserLock() {

    try {

        await UserLock.updateOne(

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
        );

    } catch (error) {

        // Gestion des initialisations simultanees
        if (error.code === 11000) {

            const existingLock = await UserLock.exists({
                _id: "user-deletion"
            });

            if (existingLock) {

                return;
            }
        }

        // Transmission des erreurs inattendues
        throw error;
    }
}

// Exportation du service
module.exports = {
    initializeUserLock
};