/* Script for Music Sync App */

// func to remove all children of a parent
function removeAllChildren(parent) { while (parent.firstChild) { parent.removeChild(parent.lastChild); } }

function putTextInParent(parent, text) { // adds a div with text to parent
    let newDiv = document.createElement('div');
    newDiv.textContent = text;
    parent.appendChild(newDiv);
}

async function pingApp() {
    console.log('pinging app...');
    try {
        const pingResponse = await fetch(`http://127.0.0.1:${appPort}/ping`);
        if (!pingResponse.ok) {
            throw new Error('HTTP error: ' + pingResponse.status);
        } else {
            console.log('App is running!');
        }
    } catch {
        console.error('App is NOT running!');
        putTextInParent(errorSect, "App is NOT running!");
        return false;
    }
}

const appPort = 9949; // the port on localhost that the app listens on

// check if app is running
pingApp();

// elements
let compareBtn = document.getElementById('compareBtn');
let syncBtn = document.getElementById('syncBtn');
let shutdownBtn = document.getElementById('shutdownBtn');

let rootTwoInput = document.getElementById('rootTwoInput');
let getRootTwoBtn = document.getElementById('getRootTwoBtn');

let outputSect = document.getElementById('outputSect');
let errorSect = document.getElementById('errorSect');

// data
let localData = {};
let remoteData = {};
let missingSongs = {};

let readyForSync = false; // have the songs in each root been gotten? have the songs been compared?
syncBtn.setAttribute("disabled", "disabled"); // disable sync button

// GET SONGS FROM GIVEN DIR
async function getSongs(rootInput, rootDataName) {
    readyForSync = false;
    syncBtn.setAttribute("disabled", "disabled"); // disable sync button
    outputSect.textContent = "LOADING...";
    //TODO add extra text if this takes a while
    try {
        // this is a promise
        const response = await fetch(`http://127.0.0.1:${appPort}/get-songs?path=` +
            encodeURIComponent(rootInput.value));

        // console.log('Root type:', rootDataName);
        // console.log('Requested path:', rootInput.value);
        // console.log('HTTP status:', response.status);
        // console.log('HTTP OK:', response.ok);

        // show error and stop if no data returned
        removeAllChildren(outputSect);
        console.log(response);
        if ((response.status == 400) && (rootDataName === 'local')) {
            console.log('no data returned for local. probably wrong path.');
            removeAllChildren(errorSect);
            putTextInParent(errorSect, 'Path given in Local Dir may not be valid. ');
            return false;
        }
        if ((response.status == 400) && (rootDataName === 'remote')) {
            console.log('no data returned for remote. probably wrong path.');
            removeAllChildren(errorSect);
            putTextInParent(errorSect, 'Path given in Remote Dir may not be valid. ');
            return false;
        }
        if (!response.ok) {  // throw early because something went wrong
            console.warn('something went wrong in getSongs method.');
            throw new Error('HTTP error: ' + response.status);
        }

        const data = await response.json();

        // Save returned data to the appropriate variable
        if (rootDataName === 'local') {
            localData = data;
        } else { // assume it's remote
            remoteData = data;
        }

        removeAllChildren(outputSect); // clear previous output

        putTextInParent( // display file count
            outputSect,
            `Found ${data.counts.total} files.`
        );

        // display file IDs and paths
        for (const [id, file] of Object.entries(data.files)) {
            continue; // skip the stuff below
            putTextInParent(outputSect, id);
            putTextInParent(outputSect, file['file.path']);
        }
        console.table(data.files);

        removeAllChildren(errorSect);
        return true;

    } catch (error) {
        console.error('Error fetching songs:', error);
        outputSect.textContent = 'Failed to fetch songs: ' + error.message;
        return false;
    }
}

// COMPARE SONGS IN ROOTS
async function compareRoots() {
    readyForSync = false;
    syncBtn.setAttribute("disabled", "disabled"); // disable sync button
    // get data from roots
    console.info('about to getsongs from local');
    if (!await getSongs(rootOneInput, 'local')) {
        console.warn('exiting compareRoots method early.');
        return false;
    }
    console.info('done getting song from local');
    console.info('about to getsongs from remote');
    if (!await getSongs(rootTwoInput, 'remote')) {
        console.warn('exiting compareRoots method early.');
        return false;
    }
    console.info('done getting song from remote');

    function formatBytes(bytes, decimals = 2) {
        // from l2aelba at https://stackoverflow.com/a/18650828 
        // or https://web.archive.org/web/20120507054320/http://codeaid.net/javascript/convert-size-in-bytes-to-human-readable-format-(javascript) 
        if (!+bytes) return '0 Bytes';
        const k = 1024; const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB', 'ZiB', 'YiB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    try {
        removeAllChildren(outputSect); // clear output from comparison
        outputSect.textContent = "SYNCING...";

        const response = await fetch(
            `http://127.0.0.1:${appPort}/compare`,
            {
                // make post body
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    local: localData.files,
                    remote: remoteData.files
                })
            });
        if (!response.ok) {
            putTextInParent(errorSect, 'Could not compare files in roots.')
            throw new Error('HTTP error: ' + response.status);
        }

        const data = await response.json();
        // console.log(data.songs);
        missingSongs = data; // save copy of data

        removeAllChildren(outputSect); // clear previous output
        // counts
        putTextInParent(outputSect, `Found ${data['counts']['local_only']} song(s) that are only in Local and ${data['counts']['remote_only']} song(s) only in Remote. They share ${data['counts']['shared']} songs.`);

        // early return if there's nothing to sync
        if (data['counts']['local_only'] == 0 && data['counts']['remote_only'] == 0) {
            console.log('nothing to sync. exiting function');
            putTextInParent(outputSect, "Both locations are already synced. ");
            return false;
        }

        // LOCAL
        let byteCount = 0; // running byte count of files
        let localList = document.createElement('ol'); // list for each song/file
        data['songs']['local_only'].forEach(song => {
            let songItem = document.createElement('li');

            // construct text of li element
            let liText = '';
            if (song['song.title']) {
                liText += `"${song['song.title']}", ` // add title
                if (song['song.disc'] && song['song.track']) {
                    liText += `track ${song['song.disc']}.${song['song.track']}, `; // add disc and track
                }
                if (!song['song.disc'] && song['song.track']) {
                    liText += `track ${song['song.disc']}, `;
                }
                liText += `by ${song['song.artist']} `; // add artist
                liText += `on ${song['song.album']} `; // add album
            } else {
                liText += `FILE: ${song['file.path']}`;
            }

            liText += ` (${formatBytes(song['file.size'])})`; // add formatted bytes count to liText
            songItem.textContent = liText;
            localList.appendChild(songItem); // add to list of local songs

            byteCount += song['file.size']; // add bytes to counter
        });
        putTextInParent(outputSect, `\r\nLOCAL (${formatBytes(byteCount)}): \r\n`);
        outputSect.appendChild(localList); // add list of local songs with details to output

        // REMOTE
        byteCount = 0; // reset byte counter
        let remoteList = document.createElement('ol'); // list for each song/file
        data['songs']['remote_only'].forEach(song => {
            let songItem = document.createElement('li');

            // construct text of li element
            let liText = '';
            if (song['song.title']) {
                liText += `"${song['song.title']}", ` // add title
                if (song['song.disc'] && song['song.track']) {
                    liText += `track ${song['song.disc']}.${song['song.track']}, `; // add disc and track
                }
                if (!song['song.disc'] && song['song.track']) {
                    liText += `track ${song['song.disc']}, `;
                }
                liText += `by ${song['song.artist']} `; // add artist
            } else {
                liText += `FILE: ${song['file.path']}`;
            }

            liText += ` (${formatBytes(song['file.size'])})`; // add formatted bytes count to liText
            songItem.textContent = liText;
            remoteList.appendChild(songItem); // add to list of remote songs

            byteCount += song['file.size']; // add bytes to counter
        });
        putTextInParent(outputSect, `\r\nREMOTE (${formatBytes(byteCount)}): \r\n`);
        outputSect.appendChild(remoteList); // add list of remote songs with details to output

        putTextInParent(outputSect, '\r\nReady to sync.\r\n');
        // console.log("Local files:", Object.keys(localData.files).length);
        // console.log("Remote files:", Object.keys(remoteData.files).length);
        // console.log("Local IDs:", Object.keys(localData.files));
        // console.log("Remote IDs:", Object.keys(remoteData.files));

        readyForSync = true; // we can now sync the files
        syncBtn.removeAttribute('disabled'); // enable sync button
    } catch (error) {
        console.error('Error comparing:', error);
        outputSect.textContent =
            'Failed to compare: ' + error.message;
    }
}


async function syncDevices() {
    readyForSync = false;
    syncBtn.setAttribute("disabled", "disabled"); // disable sync button
    compareBtn.setAttribute("disabled", "disabled"); // disable compare button

    try {
        console.log(rootOneInput.value);
        console.log(rootTwoInput.value);

        removeAllChildren(outputSect); // clear output from comparison
        outputSect.textContent = "SYNCING...";


        const response = await fetch(
            `http://127.0.0.1:${appPort}/sync`,
            {
                // make post body
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    local_songs: missingSongs['songs']['local_only'],
                    remote_songs: missingSongs['songs']['remote_only'],
                    local_root: rootOneInput.value,
                    remote_root: rootTwoInput.value,
                })
            });
        if (!response.ok) {
            putTextInParent(errorSect, 'Could not sync files.')
            throw new Error('HTTP error: ' + response.status);
        }

        const data = await response.json();
        console.log('got data back from sync');
        console.log(`Syncing took ${data['time']} seconds.`);

        removeAllChildren(outputSect);
        // report failed copies during sync
        if (Object.keys(data['failed']).length > 0) {
            putTextInParent(outputSect, `${Object.keys(data['failed']).length} copies failed.`);
            for (key in data['failed']) {
                putTextInParent(outputSect, `Failed ${key}.`);
            };
        } else {
            putTextInParent(outputSect, "Sync successfull!");
        }

        putTextInParent(outputSect, `Syncing took ${data['time']} seconds.`);


    } catch (error) {
        console.error('Error syncing:', error);
        outputSect.textContent =
            'Failed to sync: ' + error.message;
    }
    compareBtn.removeAttribute("disabled");
}

async function shutdownApp() {
    console.log('attempting to shutdown app');
    try {
        // this is a promise
        const response = await fetch(
            `http://127.0.0.1:${appPort}/shutdown`, {
                // make post body
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: ''
            });
        if (!response.ok) {  // throw early because something went wrong
            console.warn('something went wrong in shutdownApps method.');
            throw new Error('HTTP error: ' + response.status);
        }

        removeAllChildren(outputSect);
        removeAllChildren(errorSect);
        shutdownBtn.textContent = 'Shutting down...';

        // close window
        new Promise(resolve => setTimeout(resolve, 1000)).then(() => { window.close(); });


    } catch (error) {
        console.error('Error shutting down app:', error);
        removeAllChildren(errorSect);
        putTextInParent(errorSect, 'Failed to shutdown app: ' + error.message + '\nIt may already be shutdown.');
        return false;
    }
}



compareBtn.addEventListener('click', () => {
    // check if either input is empty -> return early
    if ((rootOneInput.value == null || rootOneInput.value == "") || (rootTwoInput.value == null || rootTwoInput.value == "")) {
        removeAllChildren(errorSect);
        putTextInParent(errorSect, "'Local Dir' and 'Remote Dir' fields must be filled.");
        return false;
    }

    // check if inputs are the same -> return early
    if (rootOneInput.value == rootTwoInput.value) {
        removeAllChildren(errorSect);
        putTextInParent(errorSect, "'Local Dir' and 'Remote Dir' can not be the same.");
        return false;
    }

    // COMPARE FILES
    pingApp();
    compareRoots();
});

syncBtn.addEventListener('click', () => {
    if (!readyForSync) {
        console.log('NOT READY TO SYNC!');
        return false;
    }
    console.log('READY TO SYNC.');
    syncDevices();
});

// shut down app when button clicked
shutdownBtn.addEventListener('click', async () => {
    console.log('shutdown button clicked');
    shutdownApp();
});

// Shut down Flask when the page is closed or unloaded
window.addEventListener('pagehide', function(event) {
    console.log('Page is closing. Shutting down Flask...');

    navigator.sendBeacon(
        `http://127.0.0.1:${appPort}/shutdown`
    );
});


// prevent page reloading
myForm.addEventListener('submit', (event) => { event.preventDefault(); });
