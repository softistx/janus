<template>
  <NxLayout kind="action" :preheader="placeholder('preheader', t('invitation.preheader', { organization: placeholder('organization'), brand: brand.name }))" :reason="t('invitation.reason', { organization: placeholder('organization'), brand: brand.name })">
    <NxTypography variant="headline-small">{{ t('invitation.title', { organization: placeholder('organization') }) }}</NxTypography>
    <NxOptional value="{{ invitee }}">
      <NxTypography>{{ t('common.greeting', { name: placeholder('invitee') }) }}</NxTypography>
    </NxOptional>
    <NxOptional value="{{ inviter }}">
      <NxTypography>{{ t('invitation.body', { inviter: placeholder('inviter'), organization: placeholder('organization'), role: placeholder('role'), brand: brand.name }) }}</NxTypography>
    </NxOptional>
    <NxOptional value="{{ systemOrganization }}">
      <NxTypography>{{ t('invitation.body-system', { organization: placeholder('systemOrganization'), role: placeholder('role'), brand: brand.name }) }}</NxTypography>
    </NxOptional>
    <NxButton :href="placeholder('link')">{{ t('invitation.action') }}</NxButton>
    <Spacer class="h-3" />
    <NxTypography variant="caption">{{ t('invitation.expires', { expiresIn: placeholder('expiresIn') }) }}</NxTypography>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground nx-dark-text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
    <NxTypography variant="caption">{{ t('common.footer.ignore') }}</NxTypography>
  </NxLayout>
</template>
