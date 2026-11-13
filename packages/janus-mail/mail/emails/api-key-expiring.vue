<template>
  <NxLayout kind="action" :preheader="placeholder('preheader', t('api-key-expiring.preheader', { keyName: placeholder('keyName'), expiresOn: placeholder('expiresOn') }))" :reason="t('api-key-expiring.reason', { keyName: placeholder('keyName'), place: placeholder('place'), brand: brand.name })">
    <NxTypography variant="headline-small">{{ t('api-key-expiring.title') }}</NxTypography>
    <NxTypography>{{ t('common.greeting', { name: placeholder('name') }) }}</NxTypography>
    <NxTypography>{{ t('api-key-expiring.body', { keyName: placeholder('keyName'), place: placeholder('place'), expiresOn: placeholder('expiresOn'), brand: brand.name }) }}</NxTypography>
    <NxTypography>{{ t('api-key-expiring.renew') }}</NxTypography>
    <NxButton :href="placeholder('link')">{{ t('api-key-expiring.action') }}</NxButton>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground nx-dark-text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
  </NxLayout>
</template>
