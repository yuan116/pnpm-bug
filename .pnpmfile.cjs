// @ts-check
const fs = require('node:fs');
const path = require('node:path');

const cachePath = path.resolve('node_modules', '.cache', '@yuan116', '.catalog-cache');

/** @typedef {NonNullable<ReturnType<packageVersionCatalogMap['get']>>} CatalogObject */

/**
 * @example
 *     packageVersionCatalogMap.set('vite-plugins:1.1.0', {
 *         react: '19.1.0',
 *         'react-dom': '19.1.0',
 *         'peer:vite': '^6',
 *     });
 *
 * @type {Map<string, Record<string, string>>}
 */
const packageVersionCatalogMap = new Map();
/**
 * @example
 *     packageVersionSet.add('vite-plugins:1.1.0');
 *
 * @type {Set<string>}
 */
const packageVersionSet = new Set();

module.exports = {
    hooks: {
        afterAllResolved(lockfile, context) {
            for (const key of packageVersionCatalogMap.keys()) {
                if (!packageVersionSet.has(key)) {
                    packageVersionCatalogMap.delete(key);
                }
            }

            const cacheDirectory = path.dirname(cachePath);
            if (!fs.existsSync(cacheDirectory)) {
                fs.mkdirSync(cacheDirectory, { recursive: true });
            }
            fs.writeFileSync(cachePath, JSON.stringify(Object.fromEntries(packageVersionCatalogMap)), 'utf8');

            return lockfile;
        },
        async readPackage(pkg, context) {
            if (pkg?.name?.startsWith('@yuan116/')) {
                if (pkg.dependencies['@yuan116/vite-plugin-utils'] === 'workspace:*') {
                    pkg.dependencies['@yuan116/vite-plugin-utils'] =
                        'gitlab:yuan116/vite-plugins#path:packages/utils&semver:' + pkg.version;
                }

                if (pkg.name.startsWith('@yuan116/vite-plugin-')) {
                    const catalogObject = await getCatalogObject('vite-plugins', pkg.version);

                    patchDepdencies(pkg.dependencies, catalogObject);
                    patchDepdencies(pkg.devDependencies, catalogObject);
                    patchDepdencies(pkg.peerDependencies, catalogObject);
                }
            }

            return pkg;
        },
    },
};

let hasReadCache = false;

/**
 * @param {string} repositoryName
 * @param {string} version
 */
async function getCatalogObject(repositoryName, version) {
    const key = repositoryName + ':' + version;
    packageVersionSet.add(key);

    if (!hasReadCache) {
        if (fs.existsSync(cachePath)) {
            for (const [mapKey, mapValue] of Object.entries(JSON.parse(fs.readFileSync(cachePath, 'utf8')))) {
                packageVersionCatalogMap.set(mapKey, mapValue);
            }
        }
        hasReadCache = true;
    }

    if (!packageVersionCatalogMap.has(key)) {
        const yaml = await fetch(
            `https://gitlab.com/yuan116/${repositoryName}/-/raw/${version}/pnpm-workspace.yaml`,
        ).then((response) => {
            return response.ok ? response.text() : '';
        });

        packageVersionCatalogMap.set(key, parseToCatalogObject(yaml));
    }

    return /** @type {CatalogObject} */ (packageVersionCatalogMap.get(key));
}

/**
 * @param {object} dependencies
 * @param {CatalogObject} catalogObject
 */
function patchDepdencies(dependencies, catalogObject) {
    for (const [dependencyName, dependencyVersion] of Object.entries(dependencies)) {
        if (dependencyVersion.startsWith('catalog:')) {
            const catalogName = dependencyVersion.split(':')[1];

            const catalogKey = (catalogName === '' ? '' : catalogName + ':') + dependencyName;

            if (catalogObject[catalogKey] !== undefined) {
                dependencies[dependencyName] = catalogObject[catalogKey];
            }
        }
    }
}

/** @param {string} yaml */
function parseToCatalogObject(yaml) {
    /** @type {CatalogObject} */
    const catalogObject = {};
    const lines = yaml.split('\n');

    let isDefaultCatalogMapping = false;
    if (yaml.includes('catalog:')) {
        for (const line of lines) {
            const _line = line.trim();

            if (_line === 'catalog:') {
                isDefaultCatalogMapping = true;
                continue;
            }

            if (isDefaultCatalogMapping && (_line.endsWith(':') || _line === '')) {
                break;
            }

            if (isDefaultCatalogMapping) {
                const [dependencyName, dependencyVersion] = _line.split(':');
                catalogObject[dependencyName.trim().replace(/['"]/g, '')] = dependencyVersion.trim();
                continue;
            }
        }
    }

    let isNamedCatalogMapping = false;
    if (yaml.includes('catalogs:')) {
        let namedCatalog = undefined;
        for (const line of lines) {
            if (line === 'catalogs:') {
                isNamedCatalogMapping = true;
                continue;
            }

            if (isNamedCatalogMapping && ((!line.startsWith(' ') && line.endsWith(':')) || line === '')) {
                break;
            }

            if (isNamedCatalogMapping) {
                const [dependencyName, dependencyVersion] = line.split(':');
                if (dependencyVersion === '') {
                    namedCatalog = dependencyName.trim();
                    continue;
                }

                catalogObject[namedCatalog + ':' + dependencyName.trim().replace(/['"]/g, '')] =
                    dependencyVersion.trim();
                continue;
            }
        }
    }

    return catalogObject;
}
