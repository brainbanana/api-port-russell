"use strict";

const mongoose = require("mongoose");

const User = require("../models/user");
const UserLock = require("../models/userLock");

// ==========================================
// SUPPRESSION TRANSACTIONNELLE D'UN UTILISATEUR
// ==========================================

async function deleteUserSafely(userId, requesterId) {

    // Validation des identifiants
    if (
        typeof userId !== "string" ||
        !mongoose.isObjectIdOrHexString(userId)
    ) {

        return {
            status: 400,
            error: "Identifiant utilisateur invalide"
        };
    }

    if (
        typeof requesterId !== "string" ||
        !mongoose.isObjectIdOrHexString(requesterId)
    ) {

        return {
            status: 401,
            error: "Authentification requise"
        };
    }

    // Interdiction de supprimer son propre compte
    if (
        userId.toLowerCase() ===
        requesterId.toLowerCase()
    ) {

        return {
            status: 409,
            error: "Vous ne pouvez pas supprimer votre propre compte"
        };
    }

    // Ouverture d'une session MongoDB
    const session = await mongoose.startSession();

    try {

        // Execution de la transaction
        return await session.withTransaction(

            async () => {

                // Acquisition du verrou partage
                const lockResult = await UserLock.updateOne(

                    {
                        _id: "user-deletion"
                    },

                    {
                        $inc: {
                            version: 1
                        }
                    },

                    {
                        session
                    }
                );

                // Verification du verrou
                if (
                    lockResult.matchedCount !== 1 ||
                    lockResult.modifiedCount !== 1
                ) {

                    throw new Error(
                        "Verrou utilisateur indisponible"
                    );
                }

                // Verification du demandeur
                const requester = await User.exists({
                    _id: requesterId
                }).session(session);

                if (!requester) {

                    return {
                        status: 401,
                        error: "Session invalide. Veuillez vous reconnecter."
                    };
                }

                // Verification de l'utilisateur cible
                const existingUser = await User.exists({
                    _id: userId
                }).session(session);

                if (!existingUser) {

                    return {
                        status: 404,
                        error: "Utilisateur introuvable"
                    };
                }

                // Protection du dernier compte
                const userCount = await User
                    .countDocuments()
                    .session(session);

                if (userCount <= 1) {

                    return {
                        status: 409,
                        error: "Impossible de supprimer le dernier compte utilisateur"
                    };
                }

                // Suppression de l'utilisateur
                const deletedUser = await User
                    .findByIdAndDelete(userId)
                    .select("_id")
                    .session(session);

                if (!deletedUser) {

                    return {
                        status: 404,
                        error: "Utilisateur introuvable"
                    };
                }

                // Resultat de la suppression
                return {
                    status: 200,
                    message: "Utilisateur supprimé avec succès"
                };
            },

            {
                readPreference: "primary",

                readConcern: {
                    level: "snapshot"
                },

                writeConcern: {
                    w: "majority"
                }
            }
        );

    } finally {

        // Fermeture de la session MongoDB
        await session.endSession();
    }
}

// Exportation du service
module.exports = {
    deleteUserSafely
};