"use strict";

const helmet = require("helmet");
const cookieParser = require("cookie-parser");

// Configuration des protections HTTP
function configureSecurity(app) {

    const isProduction =
        process.env.NODE_ENV === "production";

    // Désactivation de l'identification du serveur Express
    app.disable("x-powered-by");

    // Configuration des en-têtes de sécurité
    app.use(
        helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    scriptSrc: ["'self'"],
                    styleSrc: ["'self'"],
                    imgSrc: ["'self'", "data:"],
                    fontSrc: ["'self'"],
                    connectSrc: ["'self'"],
                    objectSrc: ["'none'"],
                    frameAncestors: ["'none'"],
                    formAction: ["'self'"],
                    baseUri: ["'self'"],
                    upgradeInsecureRequests:
                        isProduction ? [] : null
                }
            },

            strictTransportSecurity:
                isProduction
                    ? {
                        maxAge: 31536000,
                        includeSubDomains: true
                    }
                    : false,

            referrerPolicy: {
                policy: "no-referrer"
            }
        })
    );

    // Lecture des cookies transmis par le navigateur
    app.use(cookieParser());
}

// Exportation de la configuration
module.exports = configureSecurity;