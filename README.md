# Choeur Mgr Christophe Munzihirwa

Contributing? Start with [docs/handoff.md](docs/handoff.md).

## Local
    cd api && pip install -r requirements-dev.txt && DJANGO_DEBUG=1 python manage.py runserver
    cd web && npm ci && npm run dev

## GitHub Pages
Create the public repository `monamijer/choeur-munzihirwa`, then Settings > Pages > Source: GitHub Actions.

    git init -b main && git add . && git commit -m "feat: add PWA shell and health endpoint"
    git remote add origin https://github.com/monamijer/choeur-munzihirwa.git
    git push -u origin main

## PythonAnywhere (Bash console)
    git clone https://github.com/monamijer/choeur-munzihirwa.git
    mkvirtualenv choeur --python=/usr/bin/python3.12
    pip install -r choeur-munzihirwa/api/requirements.txt
    python -c "import secrets; print(secrets.token_urlsafe(50))"

Web tab: manual configuration, Python 3.12, virtualenv `choeur`, enable "Force HTTPS".
Replace the WSGI file with the following, using the generated key (never commit it), then Reload:

    import os, sys
    sys.path.insert(0, "/home/munzihirwa/choeur-munzihirwa/api")
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
    os.environ["DJANGO_SECRET_KEY"] = "PASTE_KEY_HERE"
    os.environ["DJANGO_ALLOWED_HOSTS"] = "munzihirwa.pythonanywhere.com"
    from django.core.wsgi import get_wsgi_application
    application = get_wsgi_application()

## Update the server (PythonAnywhere Bash console)
    cd ~/choeur-munzihirwa && git pull
    workon choeur && pip install -r api/requirements.txt
    cd api && DJANGO_DEBUG=1 python manage.py migrate
    DJANGO_DEBUG=1 python manage.py create_admin "Full Name"   # first time only

Then press Reload in the Web tab.

## Restore a backup
Upload the `.backup` file with the Files tab (never commit it), then:

    cd ~/choeur-munzihirwa/api
    DJANGO_DEBUG=1 python manage.py migrate
    DJANGO_DEBUG=1 python manage.py restore_backup ~/choeur-2027-01-01.backup --replace

Press Reload, then delete the uploaded file.

## License
Copyright (C) 2026 Monami Jérôme.

This program is free software under the GNU Affero General Public License, version 3 only
(`AGPL-3.0-only`), without any warranty. See [LICENSE](LICENSE). The bundled fonts keep their own
license (SIL OFL 1.1).
