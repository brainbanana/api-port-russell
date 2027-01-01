"use strict";

const mongoose = require("mongoose");

// ==========================================
// MODELE DE VERROUILLAGE DES UTILISATEURS
// ==========================================

const userLockSchema = new mongoose.Schema(

    {
        _id: {
            type: String,
            required: true,
            enum: ["user-deletion"]
        },

        version: {
            type: Number,
            required: true,
            default: 0,
            min: 0
        }
    },

    {
        collection: "user_locks",
        versionKey: false
    }
);

// Exportation du modele
module.exports = mongoose.model(
    "UserLock",
    userLockSchema
);