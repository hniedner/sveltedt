# The recording's backend (test/recorders/drf/Containerfile): one Django project in one file, set up as
# django-rest-framework-datatables' README says: its renderer, filter backend and pagination as Django REST framework's
# defaults, and a read-only model view set of the people, at /api/people/ (the client asks for ?format=datatables).
# `python people.py load` builds the SQLite table from rows.json (PRD-W3's synthetic rows, written by
# test/recorders/rows.ts); any other command is Django's (the container runs `runserver`).
import json
import sys
from pathlib import Path

import django
from django.conf import settings

HERE = Path(__file__).resolve().parent

settings.configure(
    DEBUG=False,
    ALLOWED_HOSTS=["localhost", "127.0.0.1"],
    ROOT_URLCONF=__name__,
    # Signs nothing this server sends; set only because Django requires one
    SECRET_KEY="recording-only",
    DATABASES={
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": HERE / "people.sqlite",
        }
    },
    INSTALLED_APPS=[
        "django.contrib.contenttypes",
        "django.contrib.auth",
        "rest_framework",
        "rest_framework_datatables",
    ],
    REST_FRAMEWORK={
        "DEFAULT_RENDERER_CLASSES": [
            "rest_framework.renderers.JSONRenderer",
            "rest_framework_datatables.renderers.DatatablesRenderer",
        ],
        "DEFAULT_FILTER_BACKENDS": [
            "rest_framework_datatables.filters.DatatablesFilterBackend",
        ],
        "DEFAULT_PAGINATION_CLASS": (
            "rest_framework_datatables.pagination.DatatablesPageNumberPagination"
        ),
        "PAGE_SIZE": 50,
        "DEFAULT_AUTHENTICATION_CLASSES": [],
        "DEFAULT_PERMISSION_CLASSES": [],
        "UNAUTHENTICATED_USER": None,
    },
)
django.setup()

from django.db import connection, models  # noqa: E402 (after setup)
from django.urls import include, path  # noqa: E402
from rest_framework import routers, serializers, viewsets  # noqa: E402


class Person(models.Model):
    id = models.CharField(primary_key=True, max_length=7)
    name = models.CharField(max_length=40)
    position = models.CharField(max_length=40)
    office = models.CharField(max_length=40)
    age = models.IntegerField()
    start = models.DateField()
    salary = models.IntegerField()

    class Meta:
        app_label = "people"
        ordering = ["id"]


class PersonSerializer(serializers.ModelSerializer):
    class Meta:
        model = Person
        fields = ["id", "name", "position", "office", "age", "start", "salary"]
        # The renderer drops every field the request names no column for; the row id stays
        datatables_always_serialize = ("id",)


class PersonViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Person.objects.all()
    serializer_class = PersonSerializer


router = routers.DefaultRouter()
router.register("people", PersonViewSet)
urlpatterns = [path("api/", include(router.urls))]

if __name__ == "__main__":
    if sys.argv[1:] == ["load"]:
        with connection.schema_editor() as editor:
            editor.create_model(Person)
        rows = json.loads((HERE / "rows.json").read_text())
        Person.objects.bulk_create(Person(**row) for row in rows)
    else:
        from django.core.management import execute_from_command_line

        execute_from_command_line(sys.argv)
