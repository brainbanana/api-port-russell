"use strict";

const bcrypt = require("bcrypt");
const User = require("../models/user");

const {
    generateToken,
    verifyToken
} = require("../services/jwt");

// Hash fictif pour limiter les attaques temporelles
const DUMMY_PASSWORD_HASH = "$2b$12$u7SECt4fTvVLdmwavVIaBOGGE5SMQaA1kyi3MYU0omlKTpN6ZatIq";

// Configuration du cookie d'authentification
function getCookieOptions() {

    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/"
    };
}

// Vérification commune des identifiants
async function verifyCredentials(body) {

    const { email, password } = body || {};

    // Validation des données reçues
    if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password ||
        email.trim().length > 254 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {

        return {
            status: 400,
            error: "Adresse e-mail ou mot de passe invalide"
        };
    }

    // Normalisation de l'adresse e-mail
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {

        return {
            status: 400,
            error: "Adresse e-mail ou mot de passe invalide"
        };
    }

    // Recherche de l'utilisateur dans MongoDB
    const user = await User.findOne({
        email: normalizedEmail
    }).select("+password +tokenVersion");

    if (!user) {

        // Comparaison fictive pour limiter les attaques temporelles
        await bcrypt.compare(
            password,
            DUMMY_PASSWORD_HASH
        );

        return {
            status: 401,
            error: "Identifiants incorrects"
        };
    }

    // Vérification du mot de passe avec bcrypt
    const passwordValid = await user.comparePassword(password);

    if (!passwordValid) {

        return {
            status: 401,
            error: "Identifiants incorrects"
        };
    }

    return { user };
}

// Informations publiques de l'utilisateur
function getPublicUser(user) {

    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email
    };
}

// Connexion depuis l'interface web
async function login(req, res, next) {

    try {

        const result = await verifyCredentials(req.body);

        if (result.error) {

            return res.status(result.status).json({
                error: result.error
            });
        }

        const user = result.user;

        // Génération du JWT
        const token = generateToken(
            user._id.toString(),
            user.tokenVersion
        );

        const payload = verifyToken(token);

        const maxAge = Math.max(
            0,
            payload.exp * 1000 - Date.now()
        );

        // Interdiction de mise en cache
        res.set("Cache-Control", "no-store");

        // Transmission du JWT dans un cookie sécurisé
        res.cookie("token", token, {
            ...getCookieOptions(),
            maxAge
        });

        return res.status(200).json({
            message: "Connexion réussie",
            user: getPublicUser(user)
        });

    } catch (error) {

        return next(error);
    }
}

// Connexion depuis un client API
async function loginApi(req, res, next) {

    try {

        const result = await verifyCredentials(req.body);

        if (result.error) {

            return res.status(result.status).json({
                error: result.error
            });
        }

        const user = result.user;

        // Génération du JWT
        const token = generateToken(
            user._id.toString(),
            user.tokenVersion
        );

        const payload = verifyToken(token);

        // Durée de validité restante en secondes
        const expiresIn = Math.max(
            0,
            payload.exp - Math.floor(Date.now() / 1000)
        );

        // Interdiction de mise en cache du JWT
        res.set("Cache-Control", "no-store");
        res.set("Pragma", "no-cache");

        // Transmission du JWT au client API
        return res.status(200).json({
            message: "Connexion réussie",
            access_token: token,
            token_type: "Bearer",
            expires_in: expiresIn,
            user: getPublicUser(user)
        });

    } catch (error) {

        return next(error);
    }
}

// Déconnexion de l'interface web
function logout(req, res) {

    res.set("Cache-Control", "no-store");

    res.clearCookie("token", getCookieOptions());

    return res.status(200).json({
        message: "Déconnexion réussie"
    });
}

// Exportation des contrôleurs
module.exports = {
    login,
    loginApi,
    logout
};