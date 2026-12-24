# Music Sync App

<!-- badges -->
![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white) 
![Flask](https://img.shields.io/badge/Flask-62b0d4?style=for-the-badge&logo=flask&logoColor=white) 
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black) 
![HTML](https://img.shields.io/badge/HTML-E34F26?style=for-the-badge&logo=html5&logoColor=white)

## What My App Does
Allows a user to sync music and lyrics (.mp3, .flac, .lrc) between their computer and an MP3 player. It is a script written in Python and employs an HTML page and JavaScript to act as a front-end for the user. It is meant to run locally on a user's machine and not remotely on a server. 

### Why Did I Make It?
- To learn about APIs and how to implement them. 
- To practice writing JavaScript and working with async functions. 
- To add more projects to my resume. 

### AI was used for: 
- CSS for web page. 
- Implementing the SQLite3 database in the Python script. 
- Code for opening/reading a file when calculating hash. 
- Helping with threading for shutting down app. 
- General troubleshooting. 


## Installation and Use
1. Clone this repository to the destination of your choice:  
    `$ git clone https://github.com/akoprea/MusicSyncApp`
1. Change directory into the project:  
   `$ cd MusicSyncApp/`  
1. OPTIONALLY: Create and activate a Python Virtual Environment (venv):  
    `$ python -m venv .venv` (or whatever name you want), and  
    `$ source .venv/bin/activate`
1. Install dependencies with pip:  
    `$ pip install -r requirements.txt`  

### Use
In the terminal (optionally, with the venv activated), run:  
    `$ python <path-to-app-folder>/music_sync_app/app.py`.  

The front-end webpage should open automatically when the script starts. If it doesn't, go to `http://127.0.0.1:9949` in your web browser.  
Follow instructions on the page to sync files.  
You can press `Ctrl+C` in the terminal to shutdown the app. Keep an eye on the terminal for more verbose error messages if something goes wrong.  


## API Calls

Note: All requests and responses are of `Content-Type: application/json`.  

### `GET http://127.0.0.1:9949`  
Opens front-end webpage. App does this anyways at runtime. 

### `GET http://127.0.0.1:9949/ping`  
Checks if the app is running.  
Returns `{"message":"The app is running."}` if it is running.  

### `GET http://127.0.0.1:9949/get-songs?path={file/path/to/songs}`  
Returns a JSON object containing information about the files in the specified path.  
**Example response:**  
```jsonc
{
    "counts": {
        ".flac": 10,
        ".lrc": 5,
        ".mp3": 20,
        "total": 30
    },
    "files": {
        "<file hash as ID>": {
            "file.md5": "<md5 hash>",
            "file.path": "<path of song>",
            "file.size": 123456,
            "song.album": "<album>",
            "song.artist": "<artist>",
            "song.disc": 1,
            "song.genre": "<genre>",
            "song.is_lossless": true,
            "song.title": "<title>",
            "song.track": 1
        }
        // Additional songs follow the same structure.
    }
}
```

### `POST http://127.0.0.1:9949/compare`  
Accepts JSON objects containing file information from two devices for comparison.  
**Example request body:**  
```jsonc
{
    "local": {
        "<file hash as ID>": {
            "file.md5": "<md5 hash>",
            "file.path": "<path of song>",
            "file.size": 123456,
            "song.album": "<album>",
            "song.artist": "<artist>",
            "song.disc": 1,
            "song.genre": "<genre>",
            "song.is_lossless": true,
            "song.title": "<title>",
            "song.track": 1
        }
        // Additional local songs follow the same structure.
    },
    "remote": {
        "<file hash as ID>": {
            "file.md5": "<md5 hash>",
            "file.path": "<path of song>",
            "file.size": 123456,
            "song.album": "<album>",
            "song.artist": "<artist>",
            "song.disc": 1,
            "song.genre": "<genre>",
            "song.is_lossless": true,
            "song.title": "<title>",
            "song.track": 1
        }
        // Additional remote songs follow the same structure.
    }
}
```  
**Example response:**  
```jsonc
{
    "counts": {
        "local_only": 5,
        "local_total": 20,
        "remote_only": 3,
        "remote_total": 18,
        "shared": 15
    },
    "songs": {
        "local_only": [
            {
                "file.md5": "<md5 hash>",
                "file.path": "<file path>",
                "file.size": 123456
            }
            // Additional local-only files follow the same structure.
        ],
        "remote_only": [
            {
                "file.md5": "<md5 hash>",
                "file.path": "<file path>",
                "file.size": 123456
            }
            // Additional remote-only files follow the same structure.
        ]
    }
}
```

### `POST http://127.0.0.1:9949/sync`  
Accepts a JSON object containing the files to synchronize between devices.  
**Example request body:**  
```jsonc
{
    "local_only": [
        {
            "file.md5": "<md5 hash>",
            "file.path": "<file path>",
            "file.size": 123456
        }
        // Additional local-only files follow the same structure.
    ],
    "remote_only": [
        {
            "file.md5": "<md5 hash>",
            "file.path": "<file path>",
            "file.size": 123456
        }
        // Additional remote-only files follow the same structure.
    ],
    "local_root": "<path to files on local>",
    "remote_root": "<path to files on remote>"
}
```  
**Example response:**  
```jsonc
{
    "failed": {
        "<source file path>": "<destination file path>"
    },
    "time": 1.25
}
```

### `GET http://127.0.0.1:9949/shutdown`  
Stops the app.  
**Example response:**  
```jsonc
{
    "message": "The app is shutting down."
}
```


## License
![License Button](https://licensebuttons.net/l/by-nc-sa/3.0/88x31.png)  
<a href="https://github.com/akoprea/MusicSyncApp">Music Sync App</a> © 2026 by <a href="https://github.com/akoprea">Zac C (Akoprea)</a> is licensed under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>  

<!-- A copy of the License can be found [here](LICENSE).   -->


## Attributions and Contributions
This project created by Zac C (Akoprea) with additional code from:  
- [l2aelba, at this StackOverflow answer](https://stackoverflow.com/a/18650828) or [here, at the original source](https://web.archive.org/web/20120507054320/http://codeaid.net/javascript/convert-size-in-bytes-to-human-readable-format-(javascript)) for the formatBytes() function code in script.js.  

Contributions are not being accepted at this time. Pull requests will be ignored.  

