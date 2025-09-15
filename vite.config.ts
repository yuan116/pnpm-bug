import spaHtmlEnhancer from '@yuan116/vite-plugin-spa-html-enhancer';
import splitChunk from '@yuan116/vite-plugin-split-chunk';
import path from 'node:path';
import { defineConfig, loadEnv, normalizePath } from 'vite';

export default defineConfig((env) => {
    const viteEnv = loadEnv(env.mode, process.cwd());
    const isProduction = env.mode === 'production';

    return {
        base: '/',
        build: {
            chunkSizeWarningLimit: 1000,
            commonjsOptions: {
                ignoreDynamicRequires: true,
                requireReturnsDefault: true,
            },
            modulePreload: false,
            outDir: 'www',
            rollupOptions: {
                output: {
                    assetFileNames(chunkInfo) {
                        if (chunkInfo.names === undefined) {
                            return '';
                        }

                        return getOutputName(isProduction, chunkInfo.names[0]!.split('.').pop()!);
                    },
                    chunkFileNames(chunkInfo) {
                        return getOutputName(isProduction, 'js');
                    },
                    compact: true,
                    generatedCode: {
                        constBindings: true,
                        objectShorthand: true,
                    },
                    indent: false,
                    manualChunks(id, meta) {
                        const appModuleIndex = id.indexOf(normalizePath('src/scripts/'));
                        if (appModuleIndex !== -1) {
                            const appModule = id.substring(appModuleIndex).split(path.sep).slice(2);

                            switch (appModule[0]) {
                                case 'apps':
                                case 'components':
                                    return ['gr', appModule[0], appModule[1]].join('-');
                                default:
                                    break;
                            }
                        }

                        return;
                    },
                    minifyInternalExports: true,
                },
                strictDeprecations: true,
                treeshake: {
                    propertyReadSideEffects: false,
                },
            },
            sourcemap: !isProduction,
            target: 'es2023',
        },
        esbuild: {
            legalComments: 'none',
            minifyIdentifiers: true,
            minifySyntax: true,
            minifyWhitespace: true,
            target: 'es2023',
            treeShaking: true,
        },
        plugins: [
            spaHtmlEnhancer({
                src: normalizePath('src/html/index.html'),
                title: viteEnv.VITE_APP_NAME,
            }),
            splitChunk({
                prefix: 'app-',
            }),
        ],
        resolve: {
            alias: {
                '@': path.resolve(import.meta.dirname, 'src/scripts'),
            },
        },
    };
});

function getOutputDirectoryName(extension: string) {
    switch (extension) {
        case 'css':
        case 'js':
            return extension;
        case 'eot':
        case 'otf':
        case 'ttf':
        case 'woff':
        case 'woff2':
            return 'fonts';
        default:
            return 'images';
    }
}

function getOutputName(isProduction: boolean, extension: string) {
    let name = `[hash].${extension}`;

    if (!isProduction) {
        name = '[name]-' + name;
    }

    return path.join('assets', getOutputDirectoryName(extension), name);
}
