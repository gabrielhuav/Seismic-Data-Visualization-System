FROM php:8.3-apache
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev \
    && docker-php-ext-install pgsql && rm -rf /var/lib/apt/lists/*
COPY api/ /var/www/sismos-api/
COPY docs/ /var/www/html/
RUN echo 'Alias /data/events.bin /var/www/sismos-api/catalogo.php' > /etc/apache2/conf-enabled/sismos.conf \
    && echo 'Alias /api/ /var/www/sismos-api/' >> /etc/apache2/conf-enabled/sismos.conf
