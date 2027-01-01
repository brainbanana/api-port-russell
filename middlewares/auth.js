"use strict";

const User = require("../models/user");
const { verifyToken } = require("../services/jwt");
const extractAuthToken = require("../services/authToken");

// Middleware d'authentification
async function authenticate(req, res, next) {

    // Récupération du JWT : cookie ou Bearer
    const { token, source, error } = extractAuthToken(req);

    // Refus d'un mode d'authentification invalide
    if (error) {

        return res.status(401).json({
            error
        });
    }

    // Vérification de la présence du jeton
    if (!token) {

        return res.status(401).json({
            error: "Authentification requise"
        });
    }

    let payload;

    // Vérification du JWT
    try {

        payload = verifyToken(token);

    } catch (error) {

        if (error.name === "TokenExpiredError") {

            return res.status(401).json({
                error: "Session expirée, veuillez vous reconnecter"
            });
        }

        if (
            error.name === "JsonWebTokenError" ||
            error.name === "NotBeforeError" ||
            error.message === "Le contenu du jeton est invalide" ||
            error.message === "Le jeton est absent ou invalide"
        ) {

            return res.status(401).json({
                error: "Jeton d'authentification invalide"
            });
        }

        return next(error);
    }

    // Vérification de l'existence de l'utilisateur
    try {

        const user = await User.findById(payload.sub)
            .select("_id +tokenVersion")
            .lean();

        if (!user) {

            return res.status(401).json({
                error: "Authentification requise"
            });
        }

        // Verification de la version enregistree dans MongoDB
        if (
            !Number.isSafeInteger(user.tokenVersion) ||
            user.tokenVersion < 0
        ) {

            return res.status(401).json({
                error: "Session invalide. Veuillez vous reconnecter."
            });
        }

        // Verification de la validite de la session
        if (payload.tokenVersion !== user.tokenVersion) {

            return res.status(401).json({
                error: "Session invalide. Veuillez vous reconnecter."
            });
        }

        // Identification de l'utilisateur
        req.user = {
            id: user._id.toString()
        };

        // Identification du mode d'authentification
        req.authSource = source;

    } catch (error) {

        return next(error);
    }

    return next();
}

// Exportation du middleware
module.exports = authenticate;