/* eslint-disable no-console */
const fs = require( 'node:fs' );
const { execFileSync } = require( 'node:child_process' );

const pluginHeader = fs.readFileSync( 'spotmap.php', 'utf8' );
const version = pluginHeader.match( /Version:\s+(\S+)/ );

if ( ! version ) {
    throw new Error( 'Could not find the plugin version in spotmap.php' );
}


// Copy the plugin readme to readme.txt
// Create the plugin zip using the WordPress scripts plugin-zip command
// Remove the temporary readme after packaging
fs.copyFileSync( 'pluginreadme.md', 'readme.txt' );
try {
    execFileSync(
        process.execPath,
        [ require.resolve( '@wordpress/scripts/scripts/plugin-zip' ) ],
        { stdio: 'inherit' }
    );
} finally {
    fs.unlinkSync( 'readme.txt' );
}

// Rename the generated zip file to include the plugin version
const output = `spotmap-${ version[ 1 ] }.zip`;
fs.renameSync( 'spotmap.zip', output );
console.log( `Created ${ output }` );
