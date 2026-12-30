"use strict";

const protectCsrf = require("./csrf");

// Validation des requêtes de connexion API
function validateTokenRequest(req, res, next) {

    // Vérification du format JSON
    if (!req.is("application/json")) {

        return res.status(415).json({
            error: "Le format application/json est obligatoire"
        });
    }

    // Refus des cookies d'authentification
    if (
        req.cookies &&
        Object.hasOwn(req.cookies, "token")
    ) {

        return res.status(400).json({
            error: "Les cookies d'authentification ne sont pas autorisés sur cette route"
        });
    }

    // Refus d'un en-tête Authorization existant
    if (req.get("Authorization") !== undefined) {

        return res.status(400).json({
            error: "L'en-tête Authorization n'est pas autorisé sur cette route"
        });
    }

    // Récupération des informations d'origine
    const origin = req.get("Origin");
    const referer = req.get("Referer");

    // Vérification de l'origine si elle est renseignée
    if (
        origin !== undefined ||
        referer !== undefined
    ) {

        return protectCsrf(req, res, next);
    }

    // Autorisation des clients API sans origine
    return next();
}

// Exportation du middleware
module.exports = validateTokenRequest;