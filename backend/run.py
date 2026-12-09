import os
from app import create_app
from app.automation import start_worker

app = create_app()

if __name__ == "__main__":
    # The Werkzeug reloader starts a parent and a serving child.
    # Only the serving child should run the background scan.
    if os.environ.get("WERKZEUG_RUN_MAIN") == "true":
        start_worker(app)
    app.run(debug=True, port=5000)
