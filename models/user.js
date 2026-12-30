"use strict";

const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

// Facteur de coût du hachage
const SALT_ROUNDS = 12;

// Définition du schéma des utilisateurs
const userSchema = new mongoose.Schema({

    // Nom de l'utilisateur
    name: {
        type: String,
        required: [true, "Le nom est obligatoire"],
        trim: true,
        minlength: [2, "Le nom doit contenir au moins 2 caractères"],
        maxlength: [100, "Le nom ne doit pas dépasser 100 caractères"]
    },

    // Adresse e-mail de l'utilisateur
    email: {
        type: String,
        required: [true, "L'adresse e-mail est obligatoire"],
        unique: true,
        trim: true,
        lowercase: true,
        maxlength: [254, "L'adresse e-mail est trop longue"],
        match: [
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
            "L'adresse e-mail est invalide"
        ]
    },

    // Mot de passe de l'utilisateur
    password: {
        type: String,
        required: [true, "Le mot de passe est obligatoire"],
        minlength: [
            12,
            "Le mot de passe doit contenir au moins 12 caractères"
        ],
        select: false,
        validate: {
            validator: function (value) {
                return Buffer.byteLength(value, "utf8") <= 72;
            },
            message: "Le mot de passe ne doit pas dépasser 72 octets"
        }
    }

}, {
    timestamps: true,
    collection: "users",

    // Exclusion du mot de passe lors de la conversion en JSON
    toJSON: {
        transform: function (doc, ret) {
            delete ret.password;
            return ret;
        }
    }
});

// Hachage automatique du mot de passe avant l'enregistrement
userSchema.pre("save", async function () {

    // Ne pas hacher un mot de passe déjà enregistré et inchangé
    if (!this.isModified("password")) {
        return;
    }

    this.password = await bcrypt.hash(
        this.password,
        SALT_ROUNDS
    );
});

// Comparaison du mot de passe lors de l'authentification
userSchema.methods.comparePassword = async function (password) {
    return bcrypt.compare(password, this.password);
};

// Création et exportation du modèle User
module.exports = mongoose.model("User", userSchema);