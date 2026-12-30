"use strict";

const jwt = require("jsonwebtoken");

// Récupération et vérification de la clé secrète
function getJwtSecret() {
    const secret = process.env.JWT_SECRET;

    if (!secret || !/^[a-f0-9]{128}$/.test(secret)) {
        throw new Error("La clé secrète JWT est absente ou invalide");
    }

    return secret;
}

// Génération d'un jeton d'authentification
function generateToken(userId) {
    if (
        typeof userId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(userId)
    ) {
        throw new Error("L'identifiant utilisateur est invalide");
    }

    return jwt.sign(
        {
            sub: userId
        },
        getJwtSecret(),
        {
            algorithm: "HS256",
            expiresIn: process.env.JWT_EXPIRES_IN || "1h"
        }
    );
}

// Vérification d'un jeton d'authentification
function verifyToken(token) {
    if (typeof token !== "string" || !token.trim()) {
        throw new Error("Le jeton est absent ou invalide");
    }

    const payload = jwt.verify(
        token,
        getJwtSecret(),
        {
            algorithms: ["HS256"]
        }
    );

    if (
        typeof payload.sub !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(payload.sub) ||
        !Number.isFinite(payload.exp)
    ) {
        throw new Error("Le contenu du jeton est invalide");
    }

    return payload;
}

// Exportation des fonctions
module.exports = {
    generateToken,
    verifyToken
};