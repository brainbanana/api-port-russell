"use strict";

const jwt = require("jsonwebtoken");

// Recuperation et verification de la cle secrete
function getJwtSecret() {

    const secret = process.env.JWT_SECRET;

    if (!secret || !/^[a-f0-9]{128}$/.test(secret)) {

        throw new Error(
            "La clé secrète JWT est absente ou invalide"
        );
    }

    return secret;
}

// Verification de la version du jeton
function isValidTokenVersion(tokenVersion) {

    return (
        Number.isSafeInteger(tokenVersion) &&
        tokenVersion >= 0
    );
}

// Generation d'un jeton JWT
function generateToken(userId, tokenVersion) {

    // Verification de l'identifiant utilisateur
    if (
        typeof userId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(userId)
    ) {

        throw new Error(
            "L'identifiant utilisateur est invalide"
        );
    }

    // Verification de la version
    if (!isValidTokenVersion(tokenVersion)) {

        throw new Error(
            "La version du jeton est invalide"
        );
    }

    // Creation du jeton signe
    return jwt.sign(

        {
            sub: userId,
            tokenVersion: tokenVersion
        },

        getJwtSecret(),

        {
            algorithm: "HS256",
            expiresIn: process.env.JWT_EXPIRES_IN || "1h"
        }
    );
}

// Verification d'un jeton JWT
function verifyToken(token) {

    if (
        typeof token !== "string" ||
        !token.trim()
    ) {

        throw new Error(
            "Le jeton est absent ou invalide"
        );
    }

    // Verification de la signature et de l'expiration
    const payload = jwt.verify(

        token,

        getJwtSecret(),

        {
            algorithms: ["HS256"]
        }
    );

    // Verification du contenu du jeton
    if (
        typeof payload.sub !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(payload.sub) ||
        !Number.isFinite(payload.exp) ||
        !isValidTokenVersion(payload.tokenVersion)
    ) {

        throw new Error(
            "Le contenu du jeton est invalide"
        );
    }

    return payload;
}

// Exportation des fonctions
module.exports = {
    generateToken,
    verifyToken
};