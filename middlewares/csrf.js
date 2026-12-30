"use strict";

// Méthodes HTTP ne modifiant pas les données
const SAFE_METHODS = new Set([
    "GET",
    "HEAD",
    "OPTIONS"
]);

// Récupération de l'origine autorisée
function getAllowedOrigin() {

    const origin = process.env.APP_ORIGIN;

    if (!origin) {

        throw new Error("APP_ORIGIN est absente");
    }

    const url = new URL(origin);

    if (
        !["http:", "https:"].includes(url.protocol) ||
        url.origin !== origin
    ) {

        throw new Error("APP_ORIGIN est invalide");
    }

    // HTTPS obligatoire en production
    if (
        process.env.NODE_ENV === "production" &&
        url.protocol !== "https:"
    ) {

        throw new Error(
            "HTTPS est obligatoire en production"
        );
    }

    return url.origin;
}

// Protection CSRF stricte
function protectCsrf(req, res, next) {

    // Autorisation des méthodes sans modification
    if (SAFE_METHODS.has(req.method)) {

        return next();
    }

    try {

        const allowedOrigin = getAllowedOrigin();

        const origin = req.get("Origin");
        const referer = req.get("Referer");

        let requestOrigin;

        // Vérification prioritaire de Origin
        if (origin !== undefined) {

            requestOrigin = origin;

        } else if (referer) {

            // Vérification de Referer en secours
            try {

                requestOrigin = new URL(referer).origin;

            } catch {

                return res.status(403).json({
                    error: "Origine de la requête non autorisée"
                });
            }
        }

        // Refus des origines non autorisées
        if (requestOrigin !== allowedOrigin) {

            return res.status(403).json({
                error: "Origine de la requête non autorisée"
            });
        }

        return next();

    } catch (error) {

        return next(error);
    }
}

// Protection CSRF des routes privées
function protectAuthenticatedCsrf(req, res, next) {

    // Vérification préalable de l'authentification
    if (
        !req.user?.id ||
        !["cookie", "bearer"].includes(req.authSource)
    ) {

        return res.status(401).json({
            error: "Authentification requise"
        });
    }

    // Exemption uniquement pour un Bearer authentifié
    if (
        req.authSource === "bearer" &&
        !req.cookies?.token
    ) {

        return next();
    }

    // Protection stricte pour les autres situations
    return protectCsrf(req, res, next);
}

// Exportation de la protection stricte
module.exports = protectCsrf;

// Exportation de la protection des routes privées
module.exports.protectAuthenticatedCsrf =
    protectAuthenticatedCsrf;