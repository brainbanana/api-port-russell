"use strict";

// Récupération du jeton d'authentification
function extractAuthToken(req) {

    const cookieToken = req.cookies?.token;
    const authorization = req.headers?.authorization;

    // Refus de deux modes d'authentification simultanés
    if (cookieToken && authorization !== undefined) {

        return {
            error: "Plusieurs modes d'authentification détectés"
        };
    }

    // Authentification Bearer
    if (authorization !== undefined) {

        if (typeof authorization !== "string") {

            return {
                error: "En-tête Authorization invalide"
            };
        }

        const match = authorization.match(
            /^Bearer ([^\s,]+)$/i
        );

        if (!match) {

            return {
                error: "En-tête Authorization invalide"
            };
        }

        return {
            token: match[1],
            source: "bearer"
        };
    }

    // Authentification par cookie
    if (cookieToken) {

        return {
            token: cookieToken,
            source: "cookie"
        };
    }

    // Aucun jeton disponible
    return {
        token: null,
        source: null
    };
}

// Exportation du service
module.exports = extractAuthToken;