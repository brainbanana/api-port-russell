"use strict";

const mongoose = require("mongoose");

// Définition du schéma des catways
const catwaySchema = new mongoose.Schema({

    // Numéro unique du catway
    catwayNumber: {
        type: Number,
        required: [true, "Le numéro du catway est obligatoire"],
        unique: true,
        min: [1, "Le numéro doit être supérieur ou égal à 1"],
        validate: {
            validator: Number.isInteger,
            message: "Le numéro du catway doit être un entier"
        }
    },

    // Type du catway
    type: {
        type: String,
        required: [true, "Le type du catway est obligatoire"],
        enum: {
            values: ["long", "short"],
            message: "Le type doit être long ou short"
        }
    },

    // Description de l'état du catway
    catwayState: {
        type: String,
        required: [true, "L'état du catway est obligatoire"],
        trim: true
    }

}, {
    collection: "catways",
    timestamps: true
});

// Création et exportation du modèle
module.exports = mongoose.model("Catway", catwaySchema);
