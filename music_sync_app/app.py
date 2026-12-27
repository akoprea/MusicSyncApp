from pathlib import Path
from tinytag import TinyTag # for metadata
from hashlib import md5 as md5
import sqlite3 # for caching in a database file
import json
from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import webbrowser
import shutil
from time import time as the_time
import traceback
from threading import Thread, Timer
import os
import signal


class FlaskServer(Thread):

    def __init__(self):
        super().__init__(daemon=True)

    def run(self):
        app.run(
            host='127.0.0.1',
            port=9949,
            debug=False,
            use_reloader=False,
            threaded=True
        )


app = Flask(__name__)
CORS(app) # ensure cross-origin reqeusts aren't blocked

@app.route('/', methods=['GET'])
def api_host(): 
    """ Opens frontend web page. """
    return render_template("index.html"), 200

@app.route("/ping", methods=['GET'])
def api_ping():
    return jsonify({'message':'The app is running.'}), 200

def shutdown_app():
    os.kill(os.getpid(), signal.SIGINT) # attempt to kill python process
    return

@app.route("/shutdown", methods=["POST"])
def api_shutdown():
    Timer(
        1, 
        shutdown_app
    ).start() # start timer to shutdown app

    return jsonify({
        'message': 'The app is shutting down.'
    }), 200 # this message may not have time to reach the browser before the app terminates

@app.route("/get-songs", methods=['GET'])
def api_get_song_data():
    initCache()

    root = request.args.get("path")

    if not root or not Path(root).is_dir():
        return jsonify({
            'error': 'The supplied path is not a valid directory.',
            'path': root
        }), 400

    paths_arr, counts = getFilePathsInRoot(root)

    obj = {
        'counts': counts,
        'files': {}
    }

    for path in paths_arr:
        data = getFileInfo(path)
        obj['files'][data['file.md5']] = data
    
    return jsonify(obj), 200

@app.route("/compare", methods=["POST"])
def api_compare():
    """Finds songs missing from local and missing from remote.

    Returns:
        dict: Data and counts of missing songs.
    """
    data = request.get_json()
    # paths already are in data!
    local_obj = data.get('local', {}) # get from POST message body
    remote_obj = data.get('remote', {})
    
    # flatten dicts to just the IDs of the songs
    local_ids = set(local_obj)
    remote_ids = set(remote_obj)
    
    # print("Local total IDs:", len(local_ids))
    # print("Remote total IDs:", len(remote_ids))
    # print("Shared IDs:", len(local_ids & remote_ids))
    # print("Local only:", len(local_ids - remote_ids))
    # print("Remote only:", len(remote_ids - local_ids))
    
    # songs_local_only = [local_obj[id] for id in (local_ids - remote_ids)]
    # songs_remote_only = [remote_obj[id] for id in (remote_ids - local_ids)]
    
    return jsonify({
        "songs": {
            'local_only': [local_obj[id] for id in (local_ids - remote_ids)], # songs only on local (missing from remote)
            'remote_only': [remote_obj[id] for id in (remote_ids - local_ids)], # songs only on remote (missing from local)
            },
        "counts": {
            'local_total': len(local_ids),
            'remote_total': len(remote_ids),
            'shared': len(local_ids & remote_ids),
            'local_only': len(local_ids - remote_ids),
            'remote_only': len(remote_ids - local_ids)
            }
        }), 200


@app.route("/sync", methods=["POST"])
def api_sync():
    """Copy files between devices. 

    Returns:
        dict: json HTTP GET response.
    """
    start_time = the_time()
    data = request.get_json()
    # get from POST message body
    local_songs = data.get('local_songs', {}) 
    remote_songs = data.get('remote_songs', {}) 
    local_root = Path(data.get('local_root', {})) # root PATH of music on local
    remote_root = Path(data.get('remote_root', {})) # root PATH of music on remote
    # print(local_songs, remote_songs)
    print(f"{local_root=} {remote_root=}")
    
    copy_plan = {} # keys are src, values are dst. they are PATHS
    copy_failed = {} # paths that failed to copy.
    
    for file in local_songs:
        song_path = Path(file['file.path'])    
        relative_path = song_path.relative_to(str(local_root)) # cut local_root out of path
        new_path = remote_root / relative_path # create a new path that the file will be copied to
        # print(f"{str(relative_path)=} {new_path=}")
        copy_plan[song_path] = new_path # add old path and new path to copy_plan
    
    for file in remote_songs:
        song_path = Path(file['file.path'])    
        relative_path = song_path.relative_to(Path(remote_root)) # cut remote_root out of path
        new_path = local_root / relative_path # create a new path that the file will be copied to
        # print(f"{str(relative_path)=} {new_path=}")
        copy_plan[Path(song_path)] = Path(new_path) # add old path and new path to copy_plan
    
    # copy files
    response_code = 200 # 200 when good. 
    for source_path in copy_plan:
        print(source_path, end=' ')
        try:
            Path(copy_plan[source_path]).parent.mkdir(parents=True, exist_ok=True) # create parent dirs of files
            shutil.copy2(source_path, copy_plan[source_path]) # copy the file WITH METADATA
            print(f'\tSuccess: {source_path} -> {copy_plan[source_path]}') # print to console
        except:
            copy_failed[Path(source_path)] = Path(copy_plan[source_path]) # add these paths to failed list.
            response_code = 207 # multi-status meaning partial success / some failed
            print(traceback.format_exc()) # print Exception traceback
    
    return jsonify(
        {
            'time': '{0:.2f}'.format(the_time() - start_time),
            'failed': copy_failed, 
         }
        ), response_code


def getFilePathsInRoot(root_dir: str): 
    """
    Makes a list of qualifying song and lyric files from root_dir. 
    Returns array of matching file paths.
    """
    good_exts_tup = ('.mp3','.flac','.lrc')
    exts_counts_dict = {
        '.mp3': 0, 
        '.flac': 0, 
        '.lrc': 0,
        'total': 0,
    }
    file_paths = [] # array of found files
    
    for path in Path(root_dir).rglob('*'):
        if path.is_file() and path.suffix in good_exts_tup:
            file_paths.append(path)
            exts_counts_dict[path.suffix] += 1
            exts_counts_dict['total'] += 1
    
    return file_paths, exts_counts_dict


def getFileInfo(file_path: str) -> dict:
    """
    Get matadata info from the given file_path. 
    """
    
    stat = Path(file_path).stat()
    file_size = stat.st_size
    modified = stat.st_mtime_ns
    
    file_path = str(file_path)

    with sqlite3.connect(CACHE_DB) as conn:
        # Check whether the file exists in cache
        cached = conn.execute("""
            SELECT md5, metadata
            FROM files
            WHERE path = ?
            AND size = ?
            AND modified = ?
        """, (file_path, file_size, modified)).fetchone()

        # CACHE HIT
        if cached:
            # print("CACHE HIT:", file_path)\
            json_data = json.loads(cached[1])
            return json_data
        # CACHE MISS
        print("CACHE MISS:", file_path)

    # Extract metadata
    try:
        tag = TinyTag.get(file_path)
        data = {
            'song.artist': tag.artist,
            'song.album': tag.album,
            'song.title': tag.title,
            'song.disc': tag.disc,
            'song.track': tag.track,
            'song.genre': tag.genre,
            'song.is_lossless': tag.is_lossless,
            'file.path': file_path,
            'file.size': file_size,
            'file.md5': None
        }
    except Exception:
        # print('assuming file is not a song')
        data = {
            'file.path': file_path,
            'file.size': file_size,
            'file.md5': None
        }

    # calculate MD5 hash
    file_hash = md5()
    with open(file_path, 'rb') as f:
        while True:
            file_data = f.read(1024 * 1024) # 1024 * 1024
            if not file_data:
                break
            file_hash.update(file_data)
    data['file.md5'] = file_hash.hexdigest()

    # save result to cache
    conn.execute("""
        INSERT OR REPLACE INTO files
        (path, size, modified, md5, metadata)
        VALUES (?, ?, ?, ?, ?)
    """, (
        file_path,
        file_size,
        modified,
        data['file.md5'],
        json.dumps(data)
    ))
    conn.commit()
    conn.close()

    ## print(data)
    return data


def initCache():
    with sqlite3.connect(CACHE_DB) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS files (
                path TEXT PRIMARY KEY,
                size INTEGER NOT NULL,
                modified INTEGER NOT NULL,
                md5 TEXT NOT NULL,
                metadata TEXT NOT NULL
            )
        """)
    return

def main():
    # pretty print json func
    global to_json
    to_json = lambda obj : print(json.dumps(obj, sort_keys=False, indent=4, separators=(',', ': ')))
    
    global CACHE_DB
    BASE_DIR = Path(__file__).resolve().parent
    CACHE_DB = BASE_DIR / "cache.sqlite3"
    
    print('Cache database EXISTS.' if CACHE_DB.is_file() else 'Cache database DOES NOT EXIST.')
    initCache()
    
    # start server
    server = FlaskServer()
    server.start()
    
    # Open frontend site page
    global frontend_url
    frontend_url = Path(BASE_DIR / "index.html").as_uri()
    Timer(1, webbrowser.open_new("http://127.0.0.1:9949")) # open page
    
    print(f"{CACHE_DB=}\n{frontend_url=}")
    
    try:
        server.join()
    except KeyboardInterrupt:
        print("Shutting down application...")
    
    return "Main"

if __name__ == "__main__":
    main()

