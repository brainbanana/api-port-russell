
"use strict";

const mongoose = require("mongoose");

// Définition du schéma des réservations
const reservationSchema = new mongoose.Schema({

    // Numéro du catway réservé
    catwayNumber: {
        type: Number,
        required: [true, "Le numéro du catway est obligatoire"],
        min: [1, "Le numéro doit être supérieur ou égal à 1"],
        validate: {
            validator: Number.isInteger,
            message: "Le numéro du catway doit être un entier"
        }
    },

    // Nom du client
    clientName: {
        type: String,
        required: [true, "Le nom du client est obligatoire"],
        trim: true
    },

    // Nom du bateau
    boatName: {
        type: String,
        required: [true, "Le nom du bateau est obligatoire"],
        trim: true
    },

    // Date de début de réservation
    checkIn: {
        type: Date,
        required: [true, "La date de début est obligatoire"]
    },

    // Date de fin de réservation
    checkOut: {
        type: Date,
        required: [true, "La date de fin est obligatoire"],
        validate: {
            validator: function (value) {
                return value > this.checkIn;
            },
            message: "La date de fin doit être postérieure à la date de début"
        }
    }

}, {
    collection: "reservations",
    timestamps: true
});

// Index pour faciliter la recherche des réservations
reservationSchema.index({
    catwayNumber: 1,
    checkIn: 1,
    checkOut: 1
});

// Création et exportation du modèle
module.exports = mongoose.model(
    "Reservation",
    reservationSchema
);
