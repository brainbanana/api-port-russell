"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const extractAuthToken = require("../services/authToken");

// TEST 1
test("Un jeton transmis par cookie est correctement extrait", () => {

    const result = extractAuthToken({
        cookies: {
            token: "jeton-fictif"
        }
    });

    assert.deepEqual(result, {
        token: "jeton-fictif",
        source: "cookie"
    });
});

// TEST 2
test("Un jeton Bearer est correctement extrait", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "Bearer jeton-fictif"
        }
    });

    assert.deepEqual(result, {
        token: "jeton-fictif",
        source: "bearer"
    });
});

// TEST 3
test("Le prefixe Bearer est insensible a la casse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "bearer jeton-fictif"
        }
    });

    assert.deepEqual(result, {
        token: "jeton-fictif",
        source: "bearer"
    });
});

// TEST 4
test("Une requete sans jeton retourne une valeur nulle", () => {

    const result = extractAuthToken({});

    assert.deepEqual(result, {
        token: null,
        source: null
    });
});

// TEST 5
test("Un cookie vide ne constitue pas un jeton", () => {

    const result = extractAuthToken({
        cookies: {
            token: ""
        }
    });

    assert.deepEqual(result, {
        token: null,
        source: null
    });
});

// TEST 6
test("Un cookie et un Bearer simultanes sont refuses", () => {

    const result = extractAuthToken({
        cookies: {
            token: "jeton-cookie"
        },
        headers: {
            authorization: "Bearer jeton-bearer"
        }
    });

    assert.deepEqual(result, {
        error: "Plusieurs modes d'authentification détectés"
    });
});

// TEST 7
test("Deux jetons identiques transmis simultanement sont refuses", () => {

    const result = extractAuthToken({
        cookies: {
            token: "meme-jeton"
        },
        headers: {
            authorization: "Bearer meme-jeton"
        }
    });

    assert.ok(result.error);
});

// TEST 8
test("Un en-tete Authorization vide est refuse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: ""
        }
    });

    assert.deepEqual(result, {
        error: "En-tête Authorization invalide"
    });
});

// TEST 9
test("Un prefixe Basic est refuse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "Basic identifiants"
        }
    });

    assert.ok(result.error);
});

// TEST 10
test("Un prefixe Bearer sans jeton est refuse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "Bearer"
        }
    });

    assert.ok(result.error);
});

// TEST 11
test("Un jeton sans prefixe Bearer est refuse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "jeton-fictif"
        }
    });

    assert.ok(result.error);
});

// TEST 12
test("Un jeton contenant des espaces est refuse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "Bearer jeton invalide"
        }
    });

    assert.ok(result.error);
});

// TEST 13
test("Plusieurs jetons dans Authorization sont refuses", () => {

    const result = extractAuthToken({
        headers: {
            authorization: "Bearer jeton1, Bearer jeton2"
        }
    });

    assert.ok(result.error);
});

// TEST 14
test("Un en-tete Authorization non textuel est refuse", () => {

    const result = extractAuthToken({
        headers: {
            authorization: 12345
        }
    });

    assert.ok(result.error);
});

// TEST 15
test("Un cookie sans rapport avec l'authentification est ignore", () => {

    const result = extractAuthToken({
        cookies: {
            theme: "clair"
        },
        headers: {
            authorization: "Bearer jeton-fictif"
        }
    });

    assert.deepEqual(result, {
        token: "jeton-fictif",
        source: "bearer"
    });
});