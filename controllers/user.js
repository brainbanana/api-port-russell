"use strict";

const mongoose = require("mongoose");
const User = require("../models/user");
const { deleteUserSafely } = require("../services/userDeletion");

// Champs autorisés dans les réponses publiques
const PUBLIC_FIELDS = "_id name email createdAt updatedAt";

// Formatage sécurisé des informations utilisateur
function formatUser(user) {

    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
    };
}

// Vérification du format d'un identifiant MongoDB
function isValidUserId(id) {

    return (
        typeof id === "string" &&
        mongoose.isObjectIdOrHexString(id)
    );
}

// GET /users
// Récupération de tous les utilisateurs
async function getUsers(req, res, next) {

    try {

        const users = await User.find()
            .select(PUBLIC_FIELDS)
            .sort({ name: 1, _id: 1 })
            .lean();

        res.set("Cache-Control", "no-store");

        return res.status(200).json(
            users.map(formatUser)
        );

    } catch (error) {

        return next(error);
    }
}

// GET /users/:id
// Récupération d'un utilisateur par son identifiant
async function getUserById(req, res, next) {

    try {

        const { id } = req.params;

        // Vérification de l'identifiant
        if (!isValidUserId(id)) {

            return res.status(400).json({
                error: "Identifiant utilisateur invalide"
            });
        }

        // Recherche de l'utilisateur
        const user = await User.findById(id)
            .select(PUBLIC_FIELDS)
            .lean();

        // Vérification de son existence
        if (!user) {

            return res.status(404).json({
                error: "Utilisateur introuvable"
            });
        }

        res.set("Cache-Control", "no-store");

        // Retour des informations autorisées
        return res.status(200).json(
            formatUser(user)
        );

    } catch (error) {

        return next(error);
    }
}

// POST /users
// Creation d'un nouvel utilisateur
async function createUser(req, res, next) {

    try {

        res.set("Cache-Control", "no-store");

        const body = req.body;

        // Verification du corps de la requete
        if (
            !body ||
            typeof body !== "object" ||
            Array.isArray(body)
        ) {

            return res.status(400).json({
                error: "Données utilisateur invalides"
            });
        }

        // Liste des champs autorises
        const allowedFields = [
            "name",
            "email",
            "password"
        ];

        const receivedFields = Object.keys(body);

        const hasUnauthorizedFields = receivedFields.some(
            field => !allowedFields.includes(field)
        );

        if (hasUnauthorizedFields) {

            return res.status(400).json({
                error: "Un ou plusieurs champs ne sont pas autorisés"
            });
        }

        const { name, email, password } = body;

        // Verification des types
        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {

            return res.status(400).json({
                error: "Le nom, l'adresse e-mail et le mot de passe sont obligatoires"
            });
        }

        // Normalisation des donnees
        const normalizedName = name.trim();
        const normalizedEmail = email.trim().toLowerCase();

        // Validation du nom
        if (
            normalizedName.length < 2 ||
            normalizedName.length > 100
        ) {

            return res.status(400).json({
                error: "Le nom doit contenir entre 2 et 100 caractères"
            });
        }

        // Validation de l'adresse e-mail
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (
            normalizedEmail.length > 254 ||
            !emailRegex.test(normalizedEmail)
        ) {

            return res.status(400).json({
                error: "Adresse e-mail invalide"
            });
        }

        // Validation du mot de passe
        if (
            password.length < 12 ||
            Buffer.byteLength(password, "utf8") > 72 ||
            password.trim().length === 0
        ) {

            return res.status(400).json({
                error: "Le mot de passe doit contenir au moins 12 caractères et ne pas dépasser 72 octets"
            });
        }

        // Verification de l'existence de l'adresse e-mail
        const existingUser = await User.exists({
            email: normalizedEmail
        });

        if (existingUser) {

            return res.status(409).json({
                error: "Cette adresse e-mail est déjà utilisée"
            });
        }

        // Creation du document Mongoose
        const user = new User({
            name: normalizedName,
            email: normalizedEmail,
            password
        });

        // Enregistrement avec hachage automatique
        await user.save();

        // Retour des informations autorisees
        return res.status(201).json(
            formatUser(user)
        );

    } catch (error) {

        // Gestion des doublons MongoDB
        if (error.code === 11000) {

            return res.status(409).json({
                error: "Cette adresse e-mail est déjà utilisée"
            });
        }

        // Gestion des erreurs de validation Mongoose
        if (error instanceof mongoose.Error.ValidationError) {

            return res.status(400).json({
                error: "Données utilisateur invalides"
            });
        }

        // Transmission des erreurs inattendues
        return next(error);
    }
}

// PUT /users/:id
// Modification d'un utilisateur
async function updateUser(req, res, next) {

    try {

        res.set("Cache-Control", "no-store");

        const { id } = req.params;

        // Verification de l'identifiant
        if (!isValidUserId(id)) {

            return res.status(400).json({
                error: "Identifiant utilisateur invalide"
            });
        }

        const body = req.body;

        // Verification du corps de la requete
        if (
            !body ||
            typeof body !== "object" ||
            Array.isArray(body)
        ) {

            return res.status(400).json({
                error: "Données utilisateur invalides"
            });
        }

        // Liste des champs autorises
        const allowedFields = [
            "name",
            "email",
            "password"
        ];

        const receivedFields = Object.keys(body);

        const hasUnauthorizedFields = receivedFields.some(
            field => !allowedFields.includes(field)
        );

        if (hasUnauthorizedFields) {

            return res.status(400).json({
                error: "Un ou plusieurs champs ne sont pas autorisés"
            });
        }

        const { name, email, password } = body;

        const hasPassword = Object.hasOwn(body, "password");

        // Verification des champs obligatoires
        if (
            typeof name !== "string" ||
            typeof email !== "string"
        ) {

            return res.status(400).json({
                error: "Le nom et l'adresse e-mail sont obligatoires"
            });
        }

        // Normalisation des donnees
        const normalizedName = name.trim();
        const normalizedEmail = email.trim().toLowerCase();

        // Validation du nom
        if (
            normalizedName.length < 2 ||
            normalizedName.length > 100
        ) {

            return res.status(400).json({
                error: "Le nom doit contenir entre 2 et 100 caractères"
            });
        }

        // Validation de l'adresse e-mail
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (
            normalizedEmail.length > 254 ||
            !emailRegex.test(normalizedEmail)
        ) {

            return res.status(400).json({
                error: "Adresse e-mail invalide"
            });
        }

        // Validation du nouveau mot de passe
        if (hasPassword) {

            if (
                typeof password !== "string" ||
                password.length < 12 ||
                Buffer.byteLength(password, "utf8") > 72 ||
                password.trim().length === 0
            ) {

                return res.status(400).json({
                    error: "Le mot de passe doit contenir au moins 12 caractères et ne pas dépasser 72 octets"
                });
            }
        }

        // Recherche de l'utilisateur
        const user = await User.findById(id)
            .select("+password +tokenVersion");

        if (!user) {

            return res.status(404).json({
                error: "Utilisateur introuvable"
            });
        }

        // Verification de l'unicite de l'adresse e-mail
        const existingUser = await User.exists({
            email: normalizedEmail,
            _id: { $ne: user._id }
        });

        if (existingUser) {

            return res.status(409).json({
                error: "Cette adresse e-mail est déjà utilisée"
            });
        }

        // Modification des informations
        user.name = normalizedName;
        user.email = normalizedEmail;

        // Modification facultative du mot de passe
        if (hasPassword) {

            user.password = password;
        }

        // Enregistrement avec hachage automatique si necessaire
        await user.save();

        // Retour des informations autorisees
        return res.status(200).json(
            formatUser(user)
        );

    } catch (error) {

        // Gestion des doublons MongoDB
        if (error.code === 11000) {

            return res.status(409).json({
                error: "Cette adresse e-mail est déjà utilisée"
            });
        }

        // Gestion des erreurs de validation Mongoose
        if (error instanceof mongoose.Error.ValidationError) {

            return res.status(400).json({
                error: "Données utilisateur invalides"
            });
        }

        // Transmission des erreurs inattendues
        return next(error);
    }
}

// ==========================================
// SUPPRESSION D'UN UTILISATEUR
// ==========================================

async function deleteUser(req, res, next) {

    try {

        // Protection contre la mise en cache
        res.set("Cache-Control", "no-store");

        // Verification de l'authentification
        if (!req.user || !isValidUserId(req.user.id)) {

            return res.status(401).json({
                error: "Authentification requise"
            });
        }

        // Recuperation de l'identifiant
        const { id } = req.params;

        // Validation de l'identifiant
        if (!isValidUserId(id)) {

            return res.status(400).json({
                error: "Identifiant utilisateur invalide"
            });
        }

        // Suppression transactionnelle securisee
        const result = await deleteUserSafely(
            id,
            req.user.id
        );

        // Gestion des refus
        if (result.status !== 200) {

            return res.status(result.status).json({
                error: result.error
            });
        }

        // Confirmation de la suppression
        return res.status(200).json({
            message: result.message
        });

    } catch (error) {

        // Transmission des erreurs inattendues
        return next(error);
    }
}

// Exportation des fonctions du contrôleur
module.exports = {
    getUsers,
    getUserById,
    createUser,
    updateUser,
    deleteUser
};