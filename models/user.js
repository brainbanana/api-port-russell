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
    },

    tokenVersion: {
        type: Number,
        default: 0,
        required: true,
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        validate: {
            validator: Number.isSafeInteger,
            message: "La version du jeton doit être un entier valide"
        },
        select: false
    }

}, {
    timestamps: true,
    collection: "users",

    // Exclusion du mot de passe lors de la conversion en JSON
    toJSON: {
        transform: function (doc, ret) {
            delete ret.password;
            delete ret.tokenVersion;
            return ret;
        }
    }
});

// Hachage du mot de passe et version des jetons
userSchema.pre("save", async function () {

    // Aucun changement si le mot de passe est intact
    if (!this.isModified("password")) {
        return;
    }

    // Hachage securise du mot de passe
    this.password = await bcrypt.hash(
        this.password,
        12
    );

    // Invalidation des anciens jetons pour un compte existant
    if (!this.isNew) {

        this.$inc("tokenVersion", 1);
    }
});

// Comparaison du mot de passe lors de l'authentification
userSchema.methods.comparePassword = async function (password) {
    return bcrypt.compare(password, this.password);
};

// Création et exportation du modèle User
module.exports = mongoose.model("User", userSchema);